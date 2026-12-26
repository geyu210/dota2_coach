#!/usr/bin/env python3
"""Automated tests for Dota2 Coach GSI Engine, ruleset, and local HTTP server."""

import io
import json
import sys
import unittest
import wave
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT / "win11"))

import coach_server  # noqa: E402


def make_gsi_packet(
    clock_time: int,
    *,
    match_id: str = "999000111",
    game_state: str = "DOTA_GAMERULES_STATE_GAME_IN_PROGRESS",
    paused: bool = False,
    hero_name: str = "npc_dota_hero_chen",
    hero_alive: bool = True,
    health: int = 800,
    max_health: int = 800,
    stunned: bool = False,
    hexed: bool = False,
    has_shard: bool = False,
    gold: int = 500,
    items: dict | None = None,
) -> dict:
    return {
        "map": {
            "matchid": match_id,
            "game_state": game_state,
            "clock_time": clock_time,
            "paused": paused,
        },
        "player": {
            "team_name": "radiant",
            "gold": gold,
        },
        "hero": {
            "name": hero_name,
            "level": 8,
            "alive": hero_alive,
            "health": health,
            "max_health": max_health,
            "health_percent": int(round((health / max(1, max_health)) * 100)),
            "stunned": stunned,
            "hexed": hexed,
            "aghanim_shard": has_shard,
        },
        "items": items or {},
    }


class CoachRulesIntegrityTest(unittest.TestCase):
    def test_rules_json_and_bundled_voices_valid(self):
        rules = json.loads((REPO_ROOT / "coach-rules.json").read_text(encoding="utf-8"))
        self.assertEqual(rules["defaultPreset"], "chen")
        self.assertIn("chen", rules["presets"])
        self.assertIn("support", rules["presets"])
        self.assertIn("mid", rules["presets"])

        cat_ids = {c["id"] for c in rules["categories"]}
        engine = coach_server.CoachEngine(settings_path=None)
        voice_map = engine.voice_map()

        # Every declared Xiaoyi voice file must exist, be a valid WAV, and NOT be truncated!
        self.assertGreaterEqual(len(rules.get("voices", [])), 50)
        for v in rules["voices"]:
            wav = REPO_ROOT / v["url"]
            self.assertTrue(wav.is_file(), f"Missing Xiaoyi wav: {wav}")
            self.assertTrue(wav.read_bytes().startswith(b"RIFF"), f"Invalid WAV: {wav}")
            with wave.open(str(wav), "rb") as w:
                dur = w.getnframes() / float(w.getframerate())
            self.assertGreaterEqual(dur, 1.35, f"Truncated Xiaoyi wav ({dur:.2f}s): {wav}")
        with wave.open(str(REPO_ROOT / "assets/xiaoyi/xy_test_voice.wav"), "rb") as w:
            self.assertGreaterEqual(w.getnframes() / float(w.getframerate()), 3.0)

        # Every preset reminder must map to an existing WAV (zero ugly SAPI fallback!)
        for preset_name, preset in rules["presets"].items():
            reminders = preset["reminders"]
            self.assertGreaterEqual(len(reminders), 10, preset_name)
            for item in reminders:
                self.assertIn(item["category"], cat_ids)
                if item["category"] in ("lane_pull", "stack"):
                    self.assertGreaterEqual(item["seconds"], 45)
                    self.assertLessEqual(item["seconds"], 900, f"No pull/stack after 15m: {preset_name} {item}")
                if item["category"] == "lotus":
                    self.assertLessEqual(item["seconds"], 900, f"No lotus after 15m: {preset_name} {item}")
                if item["category"] == "wisdom":
                    self.assertLessEqual(item["seconds"], 1260, f"No wisdom after 21m: {preset_name} {item}")
                voice_id = item.get("voiceId", "")
                self.assertTrue(voice_id, f"Missing voiceId on {preset_name} {item['seconds']}s")
                self.assertIn(voice_id, voice_map)
                wav = REPO_ROOT / voice_map[voice_id]
                self.assertTrue(wav.is_file(), f"Missing wav for {voice_id}: {wav}")

        # Every GSI rule and save item must map to an existing Xiaoyi WAV
        for key, vid in rules["systemVoices"].items():
            self.assertTrue((REPO_ROOT / voice_map[vid]).is_file(), key)
        for item_id, vid in rules["saveItemVoices"].items():
            self.assertTrue((REPO_ROOT / voice_map[vid]).is_file(), item_id)
        for rname in ("magicStickCheck", "chenShardAlert", "bloodslingerSell", "unspentGold"):
            vid = rules["gsiRules"][rname]["voiceId"]
            self.assertTrue((REPO_ROOT / voice_map[vid]).is_file(), rname)


class CoachEngineBehaviorTest(unittest.TestCase):
    def test_chen_full_match_flow_and_pauses(self):
        alerts = []
        fake_now = [1000.0]
        engine = coach_server.CoachEngine(
            settings_path=None,
            on_alert=lambda a: alerts.append(a),
            now_fn=lambda: fake_now[0],
        )
        # Start on support preset so we verify auto-detection switches to Chen!
        engine.update_settings({"preset": "support"})
        engine.manual_preset_override = False

        # 1. Pre-game Chen detected -> silently switches to chen preset with ZERO voice spam!
        engine.process_gsi(make_gsi_packet(-60, match_id="0", game_state="DOTA_GAMERULES_STATE_PRE_GAME"))
        self.assertEqual(engine.active_preset, "chen")
        self.assertEqual(alerts, [])

        # 2. Pre-game -00:55 control group (and matchid resolving from "0" -> real ID must NOT double-fire!)
        alerts.clear()
        engine.process_gsi(make_gsi_packet(-55, match_id="0", game_state="DOTA_GAMERULES_STATE_PRE_GAME"))
        self.assertEqual(len(alerts), 1)
        self.assertIn("编队", alerts[0]["message"])

        alerts.clear()
        engine.process_gsi(make_gsi_packet(-52, match_id="999000111", game_state="DOTA_GAMERULES_STATE_PRE_GAME"))
        self.assertEqual(alerts, [])

        alerts.clear()
        engine.process_gsi(make_gsi_packet(48))
        self.assertTrue(any("野怪马上刷新" in a["message"] for a in alerts))

        # 3. 01:43 stack + Magic Stick missing check (gold >= 200 at 01:43)
        alerts.clear()
        engine.process_gsi(
            make_gsi_packet(103, gold=350, items={"slot0": {"name": "item_orb_of_frost"}})
        )
        msgs = [a["message"] for a in alerts]
        self.assertTrue(any("囤双野" in m for m in msgs))
        self.assertTrue(any("魔棒" in m for m in msgs))

        # 4. Paused at 02:30 -> must NOT trigger lotus prep while paused!
        alerts.clear()
        engine.process_gsi(make_gsi_packet(150, paused=True))
        self.assertEqual(alerts, [])

        # Unpause at 02:30 -> now triggers 30s early lotus prep!
        engine.process_gsi(make_gsi_packet(150, paused=False))
        self.assertTrue(any("莲花" in a["message"] for a in alerts))

        # 5. 06:20 Wisdom prep (40s early!) and 06:42 Wisdom action (18s early!)
        alerts.clear()
        engine.process_gsi(make_gsi_packet(380))
        self.assertTrue(any("7 分钟经验符" in a["message"] for a in alerts))
        alerts.clear()
        engine.process_gsi(make_gsi_packet(402))
        self.assertTrue(any("经验符马上刷新" in a["message"] for a in alerts))

        # 6. 14:55 Shard deadline + 15:40 GSI dynamic follow-up Shard alert when gold >= 1400
        alerts.clear()
        engine.process_gsi(make_gsi_packet(895, gold=1450, has_shard=False))
        self.assertTrue(any("魔晶" in a["message"] for a in alerts))
        alerts.clear()
        engine.process_gsi(make_gsi_packet(940, gold=1520, has_shard=False))
        self.assertTrue(any("钱够1400" in a["message"] for a in alerts))

        # 7. Buy Ghost Scepter -> immediately triggers emergency hotkey reminder!
        alerts.clear()
        engine.process_gsi(
            make_gsi_packet(
                1000,
                gold=300,
                has_shard=True,
                items={"slot0": {"name": "item_ghost"}, "slot1": {"name": "item_bloodslinger"}},
            )
        )
        self.assertTrue(any("绿杖" in a["message"] and "急救快捷键" in a["message"] for a in alerts))

        # 8. Past 22:00 still holding Bloodslinger -> triggers sell reminder ONCE!
        alerts.clear()
        engine.process_gsi(
            make_gsi_packet(
                1325,
                gold=2600,
                has_shard=True,
                items={"slot0": {"name": "item_ghost"}, "slot1": {"name": "item_bloodslinger"}},
            )
        )
        self.assertTrue(any("血腥榴弹" in a["message"] for a in alerts))

        # 9. Floating >= 2500 gold for 45 seconds -> triggers unspent gold reminder!
        alerts.clear()
        engine.process_gsi(
            make_gsi_packet(
                1370,
                gold=2850,
                has_shard=True,
                items={"slot0": {"name": "item_ghost"}, "slot1": {"name": "item_bloodslinger"}},
            )
        )
        self.assertTrue(any("闲钱" in a["message"] for a in alerts))
        # Bloodslinger reminder must NOT repeat
        self.assertFalse(any("血腥榴弹" in a["message"] for a in alerts))

    def test_shard_scheduled_reminder_skipped_if_already_bought(self):
        alerts = []
        engine = coach_server.CoachEngine(settings_path=None, on_alert=lambda a: alerts.append(a))
        pkt = make_gsi_packet(890, has_shard=False, gold=500)
        # Real Dota 2 GSI uses plural key "aghanims_shard"
        del pkt["hero"]["aghanim_shard"]
        pkt["hero"]["aghanims_shard"] = True
        engine.process_gsi(pkt)
        alerts.clear()
        pkt2 = make_gsi_packet(895, has_shard=False, gold=500)
        del pkt2["hero"]["aghanim_shard"]
        pkt2["hero"]["aghanims_shard"] = True
        engine.process_gsi(pkt2)
        self.assertTrue(engine.has_shard)
        self.assertFalse(any("15分钟到" in a["message"] for a in alerts))

    def test_category_toggle_mutes_entire_track(self):
        alerts = []
        engine = coach_server.CoachEngine(settings_path=None, on_alert=lambda a: alerts.append(a))
        engine.update_settings({"preset": "chen", "categories": {"stack": False}})
        engine.process_gsi(make_gsi_packet(100))
        alerts.clear()
        engine.process_gsi(make_gsi_packet(103))
        self.assertFalse(any(a["category"] == "stack" for a in alerts))

    def test_join_mid_match_does_not_blast_stale_alerts(self):
        alerts = []
        engine = coach_server.CoachEngine(settings_path=None, on_alert=lambda a: alerts.append(a))
        engine.process_gsi(make_gsi_packet(500, hero_name="npc_dota_hero_lion"))
        self.assertEqual(alerts, [])

    def test_hero_under_attack_strict_burst_and_noise_filters(self):
        alerts = []
        fake_now = [100.0]
        engine = coach_server.CoachEngine(
            settings_path=None,
            on_alert=lambda a: alerts.append(a),
            now_fn=lambda: fake_now[0],
        )

        # Baseline full HP with Bloodslinger ready (cooldown 0)
        engine.process_gsi(
            make_gsi_packet(
                120,
                health=1000,
                max_health=1000,
                items={"slot0": {"name": "item_bloodslinger", "cooldown": 0}},
            )
        )
        alerts.clear()

        # 1. Self-casting Bloodslinger (-100 HP while cooldown jumps 0 -> 18) -> SILENT
        fake_now[0] += 0.2
        engine.process_gsi(
            make_gsi_packet(
                120,
                health=900,
                max_health=1000,
                items={"slot0": {"name": "item_bloodslinger", "cooldown": 18}},
            )
        )
        self.assertEqual(alerts, [])

        # 2. Farming neutral creeps (slow 40 HP hits every 0.8s) -> SILENT
        for hp in (860, 820, 780):
            fake_now[0] += 0.8
            engine.process_gsi(make_gsi_packet(121, health=hp, max_health=1000))
        self.assertEqual(alerts, [])

        # 3. Single stray tower shot (-100 HP = 10% < 20%) -> SILENT
        fake_now[0] += 1.0
        engine.process_gsi(make_gsi_packet(122, health=680, max_health=1000))
        self.assertEqual(alerts, [])

        # 4. Neutral Centaur stomp (stunned=True, only -50 HP = 5% < 12%) -> SILENT
        fake_now[0] += 1.0
        engine.process_gsi(make_gsi_packet(123, health=630, max_health=1000, stunned=True))
        self.assertEqual(alerts, [])

        # 5. Unequipping HP item (max_health 1000 -> 800, health 630 -> 430) -> SILENT
        fake_now[0] += 1.0
        engine.process_gsi(make_gsi_packet(124, health=430, max_health=800, stunned=False))
        self.assertEqual(alerts, [])

        # 6. Even at low HP (35%), a single 45 HP neutral hit -> SILENT (no more low-HP creep spam!)
        fake_now[0] += 1.0
        engine.process_gsi(make_gsi_packet(125, health=280, max_health=800))
        fake_now[0] += 0.9
        engine.process_gsi(make_gsi_packet(126, health=235, max_health=800))
        self.assertEqual(alerts, [])

        # 7. Real enemy burst: 0.4s drops 210 HP (26% >= 20%) -> URGENT ALERT!
        fake_now[0] += 1.0
        engine.process_gsi(make_gsi_packet(127, health=700, max_health=800))
        fake_now[0] += 0.4
        engine.process_gsi(make_gsi_packet(127, health=490, max_health=800))
        self.assertEqual(len(alerts), 1)
        self.assertEqual(alerts[0]["priority"], "urgent")
        self.assertEqual(alerts[0]["voiceId"], "xy-hero-attacked")

        # 8. Within 12s cooldown, another burst does NOT spam
        alerts.clear()
        fake_now[0] += 5.0
        engine.process_gsi(make_gsi_packet(132, health=260, max_health=800))
        self.assertEqual(alerts, [])

        # 9. After 12s cooldown: enemy stun/silence + 15% damage -> URGENT SKILL GANK ALERT!
        fake_now[0] += 13.0
        engine.process_gsi(make_gsi_packet(145, health=800, max_health=800, stunned=False))
        fake_now[0] += 0.3
        engine.process_gsi(make_gsi_packet(145, health=670, max_health=800, stunned=True))
        self.assertEqual(len(alerts), 1)
        self.assertEqual(alerts[0]["voiceId"], "xy-hero-stunned")

        # 10. Slowly chip down to 420, then after 12s cooldown a heavy burst drops hero to <=30% -> CRITICAL ALERT!
        for hp in (590, 510, 420):
            fake_now[0] += 1.0
            engine.process_gsi(make_gsi_packet(146, health=hp, max_health=800, stunned=False))
        alerts.clear()
        fake_now[0] += 13.0
        engine.process_gsi(make_gsi_packet(147, health=420, max_health=800, stunned=False))
        fake_now[0] += 0.3
        engine.process_gsi(make_gsi_packet(147, health=200, max_health=800, stunned=False))
        hero_alerts = [a for a in alerts if a["category"] == "hero_alert"]
        self.assertEqual(len(hero_alerts), 1)
        self.assertEqual(hero_alerts[0]["voiceId"], "xy-hero-critical")


class _MockSocket:
    def __init__(self, request_bytes: bytes):
        self._rfile = io.BytesIO(request_bytes)
        self._wfile = io.BytesIO()

    def makefile(self, mode: str, *args, **kwargs):
        return self._rfile if "r" in mode else self._wfile

    def sendall(self, data: bytes):
        self._wfile.write(data)

    def raw_response(self) -> bytes:
        return self._wfile.getvalue()


class CoachHttpServerTest(unittest.TestCase):
    def test_http_gsi_api_and_static_serving(self):
        speaker = coach_server.AudioSpeaker(REPO_ROOT, enabled=False, silent_mode=True)
        engine = coach_server.CoachEngine(settings_path=None)
        handler_cls = coach_server.make_request_handler(engine, speaker, REPO_ROOT)

        def req_http(method: str, path: str, payload: dict | None = None):
            body = b""
            headers = f"Host: 127.0.0.1:41234\r\nConnection: close\r\n"
            if payload is not None:
                body = json.dumps(payload).encode("utf-8")
                headers += f"Content-Type: application/json\r\nContent-Length: {len(body)}\r\n"
            raw_req = f"{method} {path} HTTP/1.1\r\n{headers}\r\n".encode("utf-8") + body
            sock = _MockSocket(raw_req)
            handler_cls(sock, ("127.0.0.1", 55555), None)
            resp_bytes = sock.raw_response()
            head, _, resp_body = resp_bytes.partition(b"\r\n\r\n")
            status_line = head.split(b"\r\n", 1)[0].decode("ascii")
            status = int(status_line.split(" ")[1])
            return status, resp_body

        try:
            # Static index + rules
            status, raw_html = req_http("GET", "/")
            self.assertEqual(status, 200)
            html = raw_html.decode("utf-8")
            self.assertIn("Dota2 Coach", html)
            self.assertIn("陈专属", html)

            status, raw_rules = req_http("GET", "/coach-rules.json")
            self.assertEqual(status, 200)
            rules = json.loads(raw_rules.decode("utf-8"))
            self.assertEqual(rules["defaultPreset"], "chen")

            # Static Chinese WAV filename (URL-encoded)
            status, raw_wav = req_http(
                "GET",
                "/assets/%E8%8E%B2%E8%8A%B1%E9%A9%AC%E4%B8%8A%E5%88%B7%E6%96%B0.wav",
            )
            self.assertEqual(status, 200)
            self.assertTrue(raw_wav.startswith(b"RIFF"))

            # Path traversal rejected
            status, _ = req_http("GET", "/../../etc/passwd")
            self.assertEqual(status, 403)

            # POST GSI packet
            status, raw_gsi = req_http("POST", "/gsi", make_gsi_packet(380, gold=1100))
            self.assertEqual(status, 200)
            self.assertTrue(json.loads(raw_gsi.decode("utf-8"))["ok"])

            # GET /api/state reflects live Chen match
            status, raw_st = req_http("GET", "/api/state")
            self.assertEqual(status, 200)
            st = json.loads(raw_st.decode("utf-8"))
            self.assertTrue(st["gsiConnected"])
            self.assertTrue(st["inMatch"])
            self.assertEqual(st["heroName"], "npc_dota_hero_chen")
            self.assertEqual(st["activePreset"], "chen")
            self.assertEqual(st["clockText"], "06:20")
            self.assertEqual(st["gold"], 1100)
            self.assertGreaterEqual(len(st["upcoming"]), 1)

            # POST /api/settings toggles category and overlay settings
            status, raw_st2 = req_http(
                "POST",
                "/api/settings",
                {
                    "preset": "mid",
                    "categories": {"lane_pull": False},
                    "overlayEnabled": True,
                    "overlayPosition": "top-center",
                },
            )
            self.assertEqual(status, 200)
            st2 = json.loads(raw_st2.decode("utf-8"))
            self.assertEqual(st2["activePreset"], "mid")
            self.assertFalse(st2["settings"]["categories"]["lane_pull"])
            self.assertEqual(st2["settings"]["overlayPosition"], "top-center")

            # POST /api/test-voice works
            status, raw_tv = req_http("POST", "/api/test-voice", {})
            self.assertEqual(status, 200)
            self.assertTrue(json.loads(raw_tv.decode("utf-8"))["ok"])
        finally:
            speaker.stop()


if __name__ == "__main__":
    unittest.main(verbosity=2)
