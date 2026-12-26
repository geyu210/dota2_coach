#!/usr/bin/env python3
"""
Dota2 Coach - Windows 11 / Cross-Platform Local GSI Voice Coach Server.

Zero third-party dependencies (Python 3 standard library only).
Listens on 127.0.0.1:41234 without Administrator privileges:
  - POST /gsi           : Receives Dota 2 Game State Integration JSON
  - GET  /api/state     : Live match state, hero detection, next reminders, log
  - POST /api/settings  : Switch preset, toggle categories, toggle PC audio
  - POST /api/test-voice: Test PC audio / TTS queue immediately
  - POST /api/simulate  : Run a fast-forward simulated Chen match for rehearsal
  - GET  /*             : Serves the static Dota2 Coach web UI from repo root
"""

from __future__ import annotations

import argparse
import json
import mimetypes
import os
import queue
import subprocess
import sys
import threading
import time
import urllib.parse
import webbrowser
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional

REPO_ROOT = Path(__file__).resolve().parent.parent
WIN11_DIR = Path(__file__).resolve().parent
RULES_PATH = REPO_ROOT / "coach-rules.json"
SETTINGS_PATH = WIN11_DIR / "coach_settings.json"

VOICE_ID_TO_FILE = {
    "builtin-control-group": "assets/按 control 加 f1 编队.wav",
    "builtin-mid-ward": "assets/中路买假眼.wav",
    "builtin-rune-soon": "assets/中路神符快要刷新.wav",
    "builtin-rune-spawned": "assets/中路神符已经刷新.wav",
    "builtin-rune-six-soon": "assets/中路六分钟神符马上刷新。.wav",
    "builtin-pull-camp": "assets/准备拉野。.wav",
    "builtin-pull-and-rune": "assets/准备拉野！中路六分钟神符马上刷新。.wav",
    "builtin-lotus": "assets/莲花马上刷新.wav",
    "builtin-lotus-spawned": "assets/莲花已经刷新.wav",
    "builtin-wisdom-soon": "assets/经验符马上刷新，请注意！.wav",
    "builtin-wisdom-spawned": "assets/经验符已经刷新.wav",
    "builtin-bounty-soon": "assets/赏金符快刷新.wav",
}

HERO_CN_NAMES = {
    "npc_dota_hero_chen": "陈 (Chen)",
    "npc_dota_hero_omniknight": "全能骑士",
    "npc_dota_hero_sniper": "狙击手",
    "npc_dota_hero_earthshaker": "撼地者",
    "npc_dota_hero_storm_spirit": "风暴之灵",
    "npc_dota_hero_ember_spirit": "灰烬之灵",
    "npc_dota_hero_void_spirit": "虚无之灵",
    "npc_dota_hero_queenofpain": "痛苦女王",
    "npc_dota_hero_puck": "帕克",
    "npc_dota_hero_invoker": "祈求者",
    "npc_dota_hero_nevermore": "影魔",
    "npc_dota_hero_lina": "莉娜",
    "npc_dota_hero_crystal_maiden": "水晶室女",
    "npc_dota_hero_witch_doctor": "巫医",
    "npc_dota_hero_lion": "莱恩",
    "npc_dota_hero_shadow_shaman": "暗影萨满",
    "npc_dota_hero_ogre_magi": "食人魔魔法师",
    "npc_dota_hero_jakiro": "杰奇洛",
    "npc_dota_hero_dazzle": "戴泽",
    "npc_dota_hero_lich": "巫妖",
    "npc_dota_hero_warlock": "术士",
    "npc_dota_hero_disruptor": "干扰者",
    "npc_dota_hero_rubick": "拉比克",
    "npc_dota_hero_bounty_hunter": "赏金猎人",
    "npc_dota_hero_ancient_apparition": "远古冰魄",
    "npc_dota_hero_undying": "不朽尸王",
    "npc_dota_hero_vengefulspirit": "复仇之魂",
    "npc_dota_hero_snapfire": "电炎绝手",
    "npc_dota_hero_hoodwink": "森海飞霞",
    "npc_dota_hero_marci": "玛西",
    "npc_dota_hero_ringmaster": "百戏大王",
}

ACTIVE_GAME_STATES = {
    "DOTA_GAMERULES_STATE_PRE_GAME",
    "DOTA_GAMERULES_STATE_GAME_IN_PROGRESS",
}

IDLE_GAME_STATES = {
    "DOTA_GAMERULES_STATE_INIT",
    "DOTA_GAMERULES_STATE_WAIT_FOR_PLAYERS_TO_LOAD",
    "DOTA_GAMERULES_STATE_HERO_SELECTION",
    "DOTA_GAMERULES_STATE_STRATEGY_TIME",
    "DOTA_GAMERULES_STATE_TEAM_SHOWCASE",
    "DOTA_GAMERULES_STATE_POST_GAME",
    "DOTA_GAMERULES_STATE_DISCONNECT",
}

MAX_LATE_TRIGGER_SECONDS = 18


def format_clock(total_seconds: int) -> str:
    sign = "-" if total_seconds < 0 else ""
    abs_sec = abs(int(total_seconds))
    hours, rem = divmod(abs_sec, 3600)
    minutes, seconds = divmod(rem, 60)
    if hours > 0:
        return f"{sign}{hours:02d}:{minutes:02d}:{seconds:02d}"
    return f"{sign}{minutes:02d}:{seconds:02d}"


def hero_display_name(hero_name: str) -> str:
    if not hero_name:
        return "未进入英雄"
    if hero_name in HERO_CN_NAMES:
        return HERO_CN_NAMES[hero_name]
    short = hero_name.replace("npc_dota_hero_", "").replace("_", " ").title()
    return short


def extract_items(items_payload: Any) -> Dict[str, List[str]]:
    """Split GSI items payload into main inventory slots and all slots."""
    main_items: List[str] = []
    all_items: List[str] = []
    if not isinstance(items_payload, dict):
        return {"main": main_items, "all": all_items}

    for slot_name, slot_data in items_payload.items():
        if not isinstance(slot_data, dict):
            continue
        item_name = str(slot_data.get("name") or "").strip()
        if not item_name or item_name == "empty":
            continue
        all_items.append(item_name)
        if str(slot_name).startswith("slot"):
            main_items.append(item_name)

    return {"main": main_items, "all": all_items}


class AudioSpeaker:
    """Thread-safe priority audio player supporting instant urgent preemption."""

    def __init__(
        self,
        repo_root: Path,
        enabled: bool = True,
        silent_mode: bool = False,
        extra_voices: Optional[Dict[str, str]] = None,
    ):
        self.repo_root = repo_root
        self.enabled = enabled
        self.silent_mode = silent_mode
        self.voice_map = dict(VOICE_ID_TO_FILE)
        if extra_voices:
            self.voice_map.update(extra_voices)
        self._queue: "queue.PriorityQueue[tuple[int, int, Optional[Dict[str, str]]]]" = queue.PriorityQueue()
        self._seq = 0
        self._seq_lock = threading.Lock()
        self._stop_event = threading.Event()
        self._ps_proc: Optional[subprocess.Popen] = None
        self._ps_lock = threading.Lock()
        self._thread = threading.Thread(target=self._run, name="coach-audio", daemon=True)
        self._thread.start()

    def set_enabled(self, enabled: bool) -> None:
        self.enabled = bool(enabled)

    def enqueue(self, text: str, voice_id: str = "", urgent: bool = False) -> None:
        if self.silent_mode or not self.enabled:
            return
        wav_path = ""
        rel = self.voice_map.get(voice_id or "")
        if rel:
            candidate = self.repo_root / rel
            if candidate.is_file():
                wav_path = str(candidate)
        if urgent and sys.platform == "win32":
            # Immediately interrupt any long routine reminder so combat alert plays with <50ms delay!
            try:
                import winsound  # type: ignore

                winsound.PlaySound(None, winsound.SND_PURGE)
            except Exception:
                pass
        with self._seq_lock:
            self._seq += 1
            seq = self._seq
        priority = 0 if urgent else 10
        self._queue.put((priority, seq, {"text": text.strip(), "wav_path": wav_path}))

    def stop(self) -> None:
        self._stop_event.set()
        with self._seq_lock:
            self._seq += 1
            seq = self._seq
        self._queue.put((0, seq, None))
        self._close_ps_worker()

    def _ensure_ps_worker(self) -> Optional[subprocess.Popen]:
        with self._ps_lock:
            if self._ps_proc and self._ps_proc.poll() is None:
                return self._ps_proc
            worker_script = self.repo_root / "win11" / "tts_worker.ps1"
            if not worker_script.is_file():
                return None
            try:
                proc = subprocess.Popen(
                    [
                        "powershell.exe",
                        "-NoProfile",
                        "-ExecutionPolicy",
                        "Bypass",
                        "-File",
                        str(worker_script),
                    ],
                    stdin=subprocess.PIPE,
                    stdout=subprocess.PIPE,
                    stderr=subprocess.DEVNULL,
                    text=True,
                    encoding="utf-8",
                    bufsize=1,
                )
                ready_line = proc.stdout.readline().strip() if proc.stdout else ""
                if ready_line == "READY":
                    self._ps_proc = proc
                    return proc
                proc.terminate()
            except Exception:
                return None
            return None

    def _close_ps_worker(self) -> None:
        with self._ps_lock:
            if self._ps_proc and self._ps_proc.poll() is None:
                try:
                    if self._ps_proc.stdin:
                        self._ps_proc.stdin.write("EXIT\n")
                        self._ps_proc.stdin.flush()
                    self._ps_proc.wait(timeout=2)
                except Exception:
                    try:
                        self._ps_proc.terminate()
                    except Exception:
                        pass
            self._ps_proc = None

    def _send_ps_command(self, command: str) -> bool:
        proc = self._ensure_ps_worker()
        if not proc or not proc.stdin or not proc.stdout:
            return False
        try:
            proc.stdin.write(command + "\n")
            proc.stdin.flush()
            proc.stdout.readline()
            return True
        except Exception:
            self._close_ps_worker()
            return False

    def _play_item(self, item: Dict[str, str]) -> None:
        wav_path = item.get("wav_path", "")
        text = item.get("text", "")

        if sys.platform == "win32":
            if wav_path:
                try:
                    import winsound  # type: ignore

                    winsound.PlaySound(wav_path, winsound.SND_FILENAME)
                    return
                except Exception:
                    if self._send_ps_command(f"WAV|{wav_path}"):
                        return
            if text:
                clean_text = text.replace("\r", " ").replace("\n", " ").strip()
                if not self._send_ps_command(f"TTS|{clean_text}"):
                    try:
                        import winsound  # type: ignore

                        winsound.Beep(740, 180)
                    except Exception:
                        pass
            return

        if sys.platform == "darwin":
            if wav_path:
                subprocess.run(["afplay", wav_path], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                return
            if text:
                subprocess.run(
                    ["say", "-v", "Tingting", text],
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                )
            return

        # Linux / generic fallback: silent log only

    def _run(self) -> None:
        while not self._stop_event.is_set():
            try:
                _, _, item = self._queue.get(timeout=0.5)
            except queue.Empty:
                continue
            if item is None:
                break
            if not self.enabled or self.silent_mode:
                continue
            try:
                self._play_item(item)
            except Exception:
                pass


class CoachEngine:
    """Deterministic coaching engine consuming Dota 2 GSI JSON payloads."""

    def __init__(
        self,
        rules_path: Path = RULES_PATH,
        settings_path: Optional[Path] = SETTINGS_PATH,
        on_alert: Optional[Callable[[Dict[str, Any]], None]] = None,
        now_fn: Callable[[], float] = time.time,
    ):
        self.rules = json.loads(rules_path.read_text(encoding="utf-8"))
        self.settings_path = settings_path
        self.on_alert = on_alert
        self.now_fn = now_fn
        self.lock = threading.RLock()

        default_preset = self.rules.get("defaultPreset", "chen")
        default_categories = {
            cat["id"]: bool(cat.get("defaultEnabled", True))
            for cat in self.rules.get("categories", [])
        }

        self.settings: Dict[str, Any] = {
            "preset": default_preset,
            "categories": default_categories,
            "autoDetectChen": True,
            "autoDetectMid": False,
            "pcAudioEnabled": True,
            "overlayEnabled": True,
            "overlayPosition": "top-right",
        }
        self._load_settings()

        # Live GSI state
        self.connected = False
        self.gsi_packet_count: int = 0
        self.last_gsi_at: float = 0.0
        self.match_id: str = ""
        self.game_state: str = "IDLE"
        self.last_logged_game_state: str = ""
        self.clock_time: int = -90
        self.paused: bool = False
        self.hero_name: str = ""
        self.hero_level: int = 0
        self.hero_alive: bool = True
        self.hero_health: int = 0
        self.hero_max_health: int = 0
        self.hero_health_percent: int = 100
        self.has_shard: bool = False
        self.gold: int = 0
        self.team_name: str = ""
        self.main_items: List[str] = []
        self.all_items: List[str] = []

        # Hero-under-attack real-time combat tracking
        self.prev_hero_hp: Optional[int] = None
        self.prev_hero_max_hp: Optional[int] = None
        self.prev_hero_cc: bool = False
        self.prev_bloodslinger_cd: float = 0.0
        self.recent_hp_losses: List[tuple[float, int]] = []
        self.last_attack_alert_at: float = -9999.0
        self.last_stun_alert_at: float = -9999.0
        self.last_critical_alert_at: float = -9999.0

        # Per-match tracking
        self.active_preset: str = self.settings["preset"]
        self.manual_preset_override: bool = False
        self.auto_switched_hero: str = ""
        self.fired_schedule_keys: set[str] = set()
        self.fired_gsi_keys: set[str] = set()
        self.known_save_items: set[str] = set()
        self.items_initialized: bool = False
        self.shard_alert_count: int = 0
        self.last_shard_alert_clock: int = -9999
        self.high_gold_since_clock: Optional[int] = None
        self.last_unspent_gold_clock: int = -9999
        self.last_clock_seen: Optional[int] = None
        self.match_synced: bool = False
        self.alert_seq: int = 0
        self.recent_alerts: List[Dict[str, Any]] = []
        self.simulation_active: bool = False

    def _load_settings(self) -> None:
        if not self.settings_path or not self.settings_path.is_file():
            return
        try:
            saved = json.loads(self.settings_path.read_text(encoding="utf-8"))
            if isinstance(saved, dict):
                preset = saved.get("preset")
                if preset in self.rules.get("presets", {}):
                    self.settings["preset"] = preset
                if isinstance(saved.get("categories"), dict):
                    for key, value in saved["categories"].items():
                        if key in self.settings["categories"]:
                            self.settings["categories"][key] = bool(value)
                if "autoDetectChen" in saved:
                    self.settings["autoDetectChen"] = bool(saved["autoDetectChen"])
                if "autoDetectMid" in saved:
                    self.settings["autoDetectMid"] = bool(saved["autoDetectMid"])
                if "pcAudioEnabled" in saved:
                    self.settings["pcAudioEnabled"] = bool(saved["pcAudioEnabled"])
                if "overlayEnabled" in saved:
                    self.settings["overlayEnabled"] = bool(saved["overlayEnabled"])
                if saved.get("overlayPosition") in ("top-right", "top-left", "top-center"):
                    self.settings["overlayPosition"] = saved["overlayPosition"]
        except Exception:
            pass

    def _save_settings(self) -> None:
        if not self.settings_path:
            return
        try:
            self.settings_path.write_text(
                json.dumps(self.settings, ensure_ascii=False, indent=2),
                encoding="utf-8",
            )
        except Exception:
            pass

    def _reset_match_runtime(self, match_id: str = "") -> None:
        self.match_id = match_id
        self.manual_preset_override = False
        self.auto_switched_hero = ""
        self.active_preset = self.settings["preset"]
        self.fired_schedule_keys.clear()
        self.fired_gsi_keys.clear()
        self.known_save_items.clear()
        self.items_initialized = False
        self.shard_alert_count = 0
        self.last_shard_alert_clock = -9999
        self.high_gold_since_clock = None
        self.last_unspent_gold_clock = -9999
        self.last_clock_seen = None
        self.match_synced = False
        self.prev_hero_hp = None
        self.prev_hero_max_hp = None
        self.prev_hero_cc = False
        self.prev_bloodslinger_cd = 0.0
        self.recent_hp_losses.clear()
        self.last_attack_alert_at = -9999.0
        self.last_stun_alert_at = -9999.0
        self.last_critical_alert_at = -9999.0

    def _emit_alert(
        self,
        message: str,
        speak_text: str,
        category: str,
        tip: str = "",
        voice_id: str = "",
        source: str = "schedule",
        clock_override: Optional[int] = None,
        priority: str = "normal",
    ) -> Dict[str, Any]:
        self.alert_seq += 1
        clock_val = self.clock_time if clock_override is None else clock_override
        alert = {
            "id": self.alert_seq,
            "at": self.now_fn(),
            "clock": clock_val,
            "clockText": format_clock(clock_val),
            "category": category,
            "message": message,
            "speakText": speak_text or message,
            "tip": tip,
            "voiceId": voice_id,
            "source": source,
            "priority": priority,
        }
        self.recent_alerts.insert(0, alert)
        self.recent_alerts = self.recent_alerts[:30]
        if self.on_alert:
            self.on_alert(alert)
        return alert

    def _schedule_key(self, preset: str, item: Dict[str, Any]) -> str:
        return f"{preset}|{item['seconds']}|{item['message']}"

    def _preset_reminders(self, preset: Optional[str] = None) -> List[Dict[str, Any]]:
        key = preset or self.active_preset
        preset_obj = self.rules.get("presets", {}).get(key) or self.rules["presets"]["chen"]
        reminders = list(preset_obj.get("reminders", []))
        reminders.sort(key=lambda r: (int(r["seconds"]), r.get("message", "")))
        return reminders

    def _category_enabled(self, category: str) -> bool:
        return bool(self.settings["categories"].get(category, True))

    def _mark_past_reminders_fired(self, clock_time: int) -> None:
        for item in self._preset_reminders():
            if int(item["seconds"]) < clock_time - 3:
                self.fired_schedule_keys.add(self._schedule_key(self.active_preset, item))

    def update_settings(self, patch: Dict[str, Any]) -> Dict[str, Any]:
        with self.lock:
            preset = patch.get("preset")
            if preset in self.rules.get("presets", {}):
                self.settings["preset"] = preset
                self.active_preset = preset
                self.manual_preset_override = True
                if self.match_synced:
                    self._mark_past_reminders_fired(self.clock_time)

            if isinstance(patch.get("categories"), dict):
                for cat_id, enabled in patch["categories"].items():
                    if cat_id in self.settings["categories"]:
                        self.settings["categories"][cat_id] = bool(enabled)

            if "autoDetectChen" in patch:
                self.settings["autoDetectChen"] = bool(patch["autoDetectChen"])
            if "autoDetectMid" in patch:
                self.settings["autoDetectMid"] = bool(patch["autoDetectMid"])
            if "pcAudioEnabled" in patch:
                self.settings["pcAudioEnabled"] = bool(patch["pcAudioEnabled"])
            if "overlayEnabled" in patch:
                self.settings["overlayEnabled"] = bool(patch["overlayEnabled"])
            if patch.get("overlayPosition") in ("top-right", "top-left", "top-center"):
                self.settings["overlayPosition"] = patch["overlayPosition"]

            self._save_settings()
            return self.get_state()

    def voice_map(self) -> Dict[str, str]:
        mapping = dict(VOICE_ID_TO_FILE)
        for v in self.rules.get("voices", []):
            if isinstance(v, dict) and v.get("id") and v.get("url"):
                mapping[str(v["id"])] = str(v["url"])
        return mapping

    def trigger_test_voice(self) -> Dict[str, Any]:
        with self.lock:
            sys_voices = self.rules.get("systemVoices", {})
            return self._emit_alert(
                message="语音教练测试正常（晓伊高清人声），陈与边路前15分钟节奏已就绪！",
                speak_text="大圣你好，知微已就绪，陈的前十五分钟节奏已开启。",
                category="coach_core",
                tip="打开 Dota 2（无边框窗口）进局后将自动对时、暂停并在右上角浮窗显示倒计时",
                voice_id=str(sys_voices.get("testVoice") or "xy-test-voice"),
                source="test",
            )

    def _maybe_auto_switch_preset(self, hero_name: str) -> List[Dict[str, Any]]:
        emitted: List[Dict[str, Any]] = []
        if not hero_name or self.manual_preset_override or self.auto_switched_hero == hero_name:
            return emitted

        auto_map = self.rules.get("autoHeroPresets", {})
        mid_heroes = set(self.rules.get("midHeroes", []))
        target_preset = ""

        if self.settings.get("autoDetectChen", True) and hero_name in auto_map:
            target_preset = auto_map[hero_name]
        elif self.settings.get("autoDetectMid", False) and hero_name in mid_heroes:
            target_preset = "mid"

        if target_preset:
            self.auto_switched_hero = hero_name
            if self.active_preset != target_preset:
                self.active_preset = target_preset
                if self.match_synced:
                    self._mark_past_reminders_fired(self.clock_time)
            if hero_name == "npc_dota_hero_chen":
                sys_voices = self.rules.get("systemVoices", {})
                emitted.append(
                    self._emit_alert(
                        message="已识别英雄：陈 (Chen)，自动开启陈专属前15分钟节奏与魔晶提醒",
                        speak_text="已识别英雄陈，自动开启前十五分钟拉野、莲花、经验符与魔晶提醒。",
                        category="coach_core",
                        tip="记得开局看阵容补 200 块魔棒，15 分钟准时买魔晶招远古怪",
                        voice_id=str(sys_voices.get("chenDetected") or "xy-chen-detected"),
                        source="gsi_auto",
                    )
                )
        return emitted

    def _evaluate_gsi_rules(self) -> List[Dict[str, Any]]:
        emitted: List[Dict[str, Any]] = []
        gsi_rules = self.rules.get("gsiRules", {})
        save_items_map: Dict[str, str] = self.rules.get("saveItems", {})

        # 1. Track newly purchased save items (put in emergency hotkey immediately!)
        current_saves = {item for item in self.all_items if item in save_items_map}
        if not self.items_initialized:
            self.known_save_items = set(current_saves)
            self.items_initialized = True
        else:
            newly_bought = sorted(current_saves - self.known_save_items)
            self.known_save_items.update(current_saves)
            rule = gsi_rules.get("saveItemHotkey", {})
            if (
                newly_bought
                and rule.get("enabled", True)
                and self._category_enabled(rule.get("category", "coach_core"))
                and self.active_preset in rule.get("presets", [])
            ):
                for item_id in newly_bought:
                    rule_key = f"save_item|{item_id}"
                    if rule_key in self.fired_gsi_keys:
                        continue
                    self.fired_gsi_keys.add(rule_key)
                    item_cn = save_items_map[item_id]
                    save_voices = self.rules.get("saveItemVoices", {})
                    emitted.append(
                        self._emit_alert(
                            message=rule.get("messageTemplate", "").format(item=item_cn),
                            speak_text=rule.get("speakTemplate", "").format(item=item_cn),
                            category=rule.get("category", "coach_core"),
                            tip=rule.get("tip", ""),
                            voice_id=str(save_voices.get(item_id) or ""),
                            source="gsi_rule",
                        )
                    )

        # 2. Early Magic Stick check (once per match)
        stick_rule = gsi_rules.get("magicStickCheck", {})
        if (
            stick_rule.get("enabled", True)
            and "magic_stick" not in self.fired_gsi_keys
            and self._category_enabled(stick_rule.get("category", "coach_core"))
            and self.active_preset in stick_rule.get("presets", [])
            and self.hero_alive
            and int(stick_rule.get("minClockSeconds", 95))
            <= self.clock_time
            <= int(stick_rule.get("maxClockSeconds", 240))
            and self.gold >= int(stick_rule.get("minGold", 200))
        ):
            has_stick = any(
                item in ("item_magic_stick", "item_magic_wand", "item_holy_locket")
                for item in self.all_items
            )
            if has_stick:
                self.fired_gsi_keys.add("magic_stick")
            else:
                self.fired_gsi_keys.add("magic_stick")
                emitted.append(
                    self._emit_alert(
                        message=stick_rule["message"],
                        speak_text=stick_rule.get("speakText", stick_rule["message"]),
                        category=stick_rule.get("category", "coach_core"),
                        tip=stick_rule.get("tip", ""),
                        voice_id=str(stick_rule.get("voiceId") or ""),
                        source="gsi_rule",
                    )
                )

        # 3. Chen 15:00 Shard hard deadline reminder
        shard_rule = gsi_rules.get("chenShardAlert", {})
        if (
            shard_rule.get("enabled", True)
            and self._category_enabled(shard_rule.get("category", "coach_core"))
            and self.hero_name == shard_rule.get("hero", "npc_dota_hero_chen")
            and not self.has_shard
            and self.hero_alive
            and self.clock_time >= int(shard_rule.get("minClockSeconds", 902))
            and self.gold >= int(shard_rule.get("minGold", 1400))
            and self.shard_alert_count < int(shard_rule.get("maxTriggers", 2))
            and (self.clock_time - self.last_shard_alert_clock)
            >= int(shard_rule.get("repeatCooldownSeconds", 50))
        ):
            self.shard_alert_count += 1
            self.last_shard_alert_clock = self.clock_time
            emitted.append(
                self._emit_alert(
                    message=shard_rule["message"],
                    speak_text=shard_rule.get("speakText", shard_rule["message"]),
                    category=shard_rule.get("category", "coach_core"),
                    tip=shard_rule.get("tip", ""),
                    voice_id=str(shard_rule.get("voiceId") or ""),
                    source="gsi_rule",
                )
            )

        # 4. Bloodslinger sell reminder after 22:00
        bs_rule = gsi_rules.get("bloodslingerSell", {})
        if (
            bs_rule.get("enabled", True)
            and "bloodslinger_sell" not in self.fired_gsi_keys
            and self._category_enabled(bs_rule.get("category", "coach_core"))
            and self.active_preset in bs_rule.get("presets", [])
            and self.clock_time >= int(bs_rule.get("minClockSeconds", 1320))
            and "item_bloodslinger" in self.main_items
        ):
            self.fired_gsi_keys.add("bloodslinger_sell")
            emitted.append(
                self._emit_alert(
                    message=bs_rule["message"],
                    speak_text=bs_rule.get("speakText", bs_rule["message"]),
                    category=bs_rule.get("category", "coach_core"),
                    tip=bs_rule.get("tip", ""),
                    voice_id=str(bs_rule.get("voiceId") or ""),
                    source="gsi_rule",
                )
            )

        # 5. Unspent gold reminder (don't float 2500+ gold into late fights)
        gold_rule = gsi_rules.get("unspentGold", {})
        min_gold = int(gold_rule.get("minGold", 2500))
        if (
            gold_rule.get("enabled", True)
            and self._category_enabled(gold_rule.get("category", "coach_core"))
            and self.active_preset in gold_rule.get("presets", [])
            and self.clock_time >= int(gold_rule.get("minClockSeconds", 960))
            and self.hero_alive
            and self.gold >= min_gold
        ):
            if self.high_gold_since_clock is None:
                self.high_gold_since_clock = self.clock_time
            sustain = int(gold_rule.get("sustainSeconds", 40))
            cooldown = int(gold_rule.get("repeatCooldownSeconds", 300))
            if (
                self.clock_time - self.high_gold_since_clock >= sustain
                and self.clock_time - self.last_unspent_gold_clock >= cooldown
            ):
                self.last_unspent_gold_clock = self.clock_time
                self.high_gold_since_clock = None
                emitted.append(
                    self._emit_alert(
                        message=gold_rule.get("messageTemplate", "").format(gold=self.gold),
                        speak_text=gold_rule.get("speakTemplate", "").format(gold=self.gold),
                        category=gold_rule.get("category", "coach_core"),
                        tip=gold_rule.get("tip", ""),
                        voice_id=str(gold_rule.get("voiceId") or ""),
                        source="gsi_rule",
                    )
                )
        else:
            self.high_gold_since_clock = None

        return emitted

    def _get_bloodslinger_cooldown(self, items_data: Dict[str, Any]) -> float:
        if not isinstance(items_data, dict):
            return 0.0
        for slot_val in items_data.values():
            if isinstance(slot_val, dict) and slot_val.get("name") == "item_bloodslinger":
                try:
                    return float(slot_val.get("cooldown") or 0.0)
                except (TypeError, ValueError):
                    return 0.0
        return 0.0

    def _evaluate_hero_under_attack(
        self, hero_data: Dict[str, Any], items_data: Dict[str, Any]
    ) -> List[Dict[str, Any]]:
        emitted: List[Dict[str, Any]] = []
        rule = self.rules.get("gsiRules", {}).get("heroUnderAttack", {})
        if not rule.get("enabled", True):
            return emitted
        category = rule.get("category", "hero_alert")
        if not self._category_enabled(category):
            return emitted
        if self.active_preset not in rule.get("presets", ["chen", "support", "mid"]):
            return emitted

        now = self.now_fn()
        bs_cd = self._get_bloodslinger_cooldown(items_data)
        bs_just_cast = bs_cd > 0.0 and self.prev_bloodslinger_cd <= 0.0
        self.prev_bloodslinger_cd = bs_cd

        if not self.hero_alive:
            self.prev_hero_hp = None
            self.prev_hero_max_hp = None
            self.prev_hero_cc = False
            self.recent_hp_losses.clear()
            return emitted

        raw_hp = hero_data.get("health")
        raw_max_hp = hero_data.get("max_health")
        raw_pct = hero_data.get("health_percent")
        has_enemy_debuff = any(
            bool(hero_data.get(flag))
            for flag in ("stunned", "hexed", "silenced", "muted", "disarmed", "break")
        )

        if raw_hp is None or raw_max_hp is None:
            self.prev_hero_cc = has_enemy_debuff
            return emitted

        curr_hp = int(raw_hp)
        curr_max_hp = max(1, int(raw_max_hp))
        hp_pct = int(raw_pct) if raw_pct is not None else int(round((curr_hp / curr_max_hp) * 100))

        self.hero_health = curr_hp
        self.hero_max_health = curr_max_hp
        self.hero_health_percent = hp_pct

        # Track real HP drops (filtering item unequip & own Bloodslinger self-cost)
        if self.prev_hero_hp is not None:
            drop = self.prev_hero_hp - curr_hp
            max_hp_drop = (
                (self.prev_hero_max_hp - curr_max_hp)
                if self.prev_hero_max_hp is not None
                else 0
            )
            if max_hp_drop > 0 and drop <= max_hp_drop + 5:
                drop = 0
            if bs_just_cast and 70 <= drop <= 130 and not has_enemy_debuff:
                drop = 0
            if drop > 0:
                self.recent_hp_losses.append((now, drop))

        self.prev_hero_hp = curr_hp
        self.prev_hero_max_hp = curr_max_hp
        self.prev_hero_cc = has_enemy_debuff

        burst_window = float(rule.get("windowSeconds", 0.6))
        debuff_window = float(rule.get("debuffWindowSeconds", 0.8))
        keep_window = max(burst_window, debuff_window)
        self.recent_hp_losses = [
            (t, d) for (t, d) in self.recent_hp_losses if (now - t) <= keep_window
        ]

        cooldown = float(rule.get("cooldownSeconds", 12.0))
        if (now - self.last_attack_alert_at) < cooldown:
            return emitted

        burst_loss = sum(d for t, d in self.recent_hp_losses if (now - t) <= burst_window)
        debuff_loss = sum(d for t, d in self.recent_hp_losses if (now - t) <= debuff_window)

        burst_pct = float(rule.get("burstDamagePercent", 0.20))
        burst_min_flat = int(rule.get("burstMinFlat", 150))
        burst_thresh = max(burst_min_flat, int(curr_max_hp * burst_pct))

        debuff_pct = float(rule.get("debuffDamagePercent", 0.12))
        debuff_min_flat = int(rule.get("debuffMinFlat", 100))
        debuff_thresh = max(debuff_min_flat, int(curr_max_hp * debuff_pct))

        crit_hp_pct = int(rule.get("criticalHpPercent", 30))

        is_heavy_burst = burst_loss >= burst_thresh
        is_skill_gank = has_enemy_debuff and (debuff_loss >= debuff_thresh)

        if not (is_heavy_burst or is_skill_gank):
            return emitted

        self.last_attack_alert_at = now
        self.recent_hp_losses.clear()
        loss_shown = burst_loss if is_heavy_burst else debuff_loss
        loss_pct = int(round((loss_shown / curr_max_hp) * 100))

        if hp_pct <= crit_hp_pct:
            emitted.append(
                self._emit_alert(
                    message=f"遭遇高爆发血量危险（{hp_pct}%，瞬掉 {loss_pct}%）！快交保命或大招",
                    speak_text="血量危险，快交保命或大招！",
                    category=category,
                    tip="立刻拍急救格（绿杖/微光/吹风）或交上帝之手",
                    voice_id=str(rule.get("criticalVoiceId") or "xy-hero-critical"),
                    source="gsi_urgent",
                    priority="urgent",
                )
            )
        elif is_skill_gank:
            emitted.append(
                self._emit_alert(
                    message=f"中敌方技能被抓！血量 {hp_pct}%（瞬掉 {loss_pct}%）",
                    speak_text="本体被控，快看英雄！",
                    category=category,
                    tip="立刻切回本体交保命装或拉扯",
                    voice_id=str(rule.get("stunnedVoiceId") or "xy-hero-stunned"),
                    source="gsi_urgent",
                    priority="urgent",
                )
            )
        else:
            emitted.append(
                self._emit_alert(
                    message=f"本体遭遇高爆发！血量 {hp_pct}%（瞬掉 {loss_pct}%）",
                    speak_text="英雄被打，快看本体！",
                    category=category,
                    tip="0.6秒内骤降超20%血量，立刻切回本体",
                    voice_id=str(rule.get("attackedVoiceId") or "xy-hero-attacked"),
                    source="gsi_urgent",
                    priority="urgent",
                )
            )

        return emitted

    def process_gsi(self, payload: Dict[str, Any]) -> List[Dict[str, Any]]:
        """Process one Dota 2 GSI JSON payload and return any newly triggered alerts."""
        emitted: List[Dict[str, Any]] = []
        if not isinstance(payload, dict):
            return emitted

        with self.lock:
            was_connected = self.connected
            self.connected = True
            self.gsi_packet_count += 1
            self.last_gsi_at = self.now_fn()

            map_data = payload.get("map") if isinstance(payload.get("map"), dict) else {}
            player_data = payload.get("player") if isinstance(payload.get("player"), dict) else {}
            hero_data = payload.get("hero") if isinstance(payload.get("hero"), dict) else {}
            items_data = payload.get("items") if isinstance(payload.get("items"), dict) else {}

            if not map_data:
                self.game_state = "IDLE"
                if not was_connected:
                    print("[GSI 已连通] 已收到 Dota 2 客户端心跳（当前在主界面，尚未进入对局）", flush=True)
                return emitted

            game_state = str(map_data.get("game_state") or "IDLE")
            match_id = str(map_data.get("matchid") or map_data.get("match_id") or "")
            raw_clock = map_data.get("clock_time")
            paused = bool(map_data.get("paused", False))

            if (not was_connected) or (game_state != self.last_logged_game_state):
                self.last_logged_game_state = game_state
                hero_preview = str(hero_data.get("name") or "") or "未选定"
                clock_preview = format_clock(int(raw_clock)) if raw_clock is not None else "--:--"
                print(
                    f"[GSI 已连通] 状态={game_state} | 时间={clock_preview} | 英雄={hero_preview}",
                    flush=True,
                )

            self.game_state = game_state
            self.paused = paused

            if game_state in IDLE_GAME_STATES:
                if match_id and match_id != self.match_id:
                    self._reset_match_runtime(match_id)
                elif game_state in ("DOTA_GAMERULES_STATE_POST_GAME", "DOTA_GAMERULES_STATE_DISCONNECT"):
                    self.high_gold_since_clock = None
                return emitted

            if raw_clock is None:
                return emitted

            clock_time = int(raw_clock)

            # Detect new match or lobby reset
            is_new_match = False
            if match_id and self.match_id and match_id != self.match_id:
                is_new_match = True
            elif self.last_clock_seen is not None and clock_time < self.last_clock_seen - 45:
                is_new_match = True

            if is_new_match:
                self._reset_match_runtime(match_id)

            if match_id and not self.match_id:
                self.match_id = match_id

            self.clock_time = clock_time
            self.last_clock_seen = clock_time

            if "team_name" in player_data:
                self.team_name = str(player_data.get("team_name") or "")
            if "gold" in player_data and player_data.get("gold") is not None:
                self.gold = int(player_data["gold"])

            hero_name = str(hero_data.get("name") or "")
            if hero_name:
                self.hero_name = hero_name
            if "level" in hero_data and hero_data.get("level") is not None:
                self.hero_level = int(hero_data["level"])
            if "alive" in hero_data:
                self.hero_alive = bool(hero_data["alive"])
            if "aghanims_shard" in hero_data:
                self.has_shard = bool(hero_data["aghanims_shard"])
            elif "aghanim_shard" in hero_data:
                self.has_shard = bool(hero_data["aghanim_shard"])

            extracted = extract_items(items_data)
            if items_data:
                self.main_items = extracted["main"]
                self.all_items = extracted["all"]

            # Auto-detect hero preset (e.g. Chen) before first schedule sync
            emitted.extend(self._maybe_auto_switch_preset(self.hero_name))

            # On first active packet of a match, mark older reminders fired if joining mid-match
            if not self.match_synced:
                self.match_synced = True
                if clock_time > 10:
                    self._mark_past_reminders_fired(clock_time)

            if game_state not in ACTIVE_GAME_STATES or paused:
                return emitted

            # Evaluate scheduled reminders for current clock
            for item in self._preset_reminders():
                key = self._schedule_key(self.active_preset, item)
                if key in self.fired_schedule_keys:
                    continue
                target_sec = int(item["seconds"])
                if target_sec <= clock_time:
                    self.fired_schedule_keys.add(key)
                    if clock_time - target_sec > MAX_LATE_TRIGGER_SECONDS:
                        continue
                    if not self._category_enabled(item.get("category", "coach_core")):
                        continue
                    if item.get("skipIfHasShard") and self.has_shard:
                        continue
                    emitted.append(
                        self._emit_alert(
                            message=item["message"],
                            speak_text=item.get("speakText", item["message"]),
                            category=item.get("category", "coach_core"),
                            tip=item.get("tip", ""),
                            voice_id=item.get("voiceId", ""),
                            source="schedule",
                        )
                    )

            # Evaluate dynamic GSI coaching rules + real-time hero under attack!
            emitted.extend(self._evaluate_hero_under_attack(hero_data, items_data))
            emitted.extend(self._evaluate_gsi_rules())

            return emitted

    def upcoming_reminders(self, limit: int = 4) -> List[Dict[str, Any]]:
        results: List[Dict[str, Any]] = []
        for item in self._preset_reminders():
            if not self._category_enabled(item.get("category", "coach_core")):
                continue
            key = self._schedule_key(self.active_preset, item)
            if key in self.fired_schedule_keys:
                continue
            sec = int(item["seconds"])
            if sec < self.clock_time:
                continue
            if item.get("skipIfHasShard") and self.has_shard:
                continue
            results.append(
                {
                    "seconds": sec,
                    "timeText": format_clock(sec),
                    "countdownSeconds": max(0, sec - self.clock_time),
                    "category": item.get("category", "coach_core"),
                    "message": item["message"],
                    "tip": item.get("tip", ""),
                }
            )
            if len(results) >= limit:
                break
        return results

    def get_state(self) -> Dict[str, Any]:
        with self.lock:
            now = self.now_fn()
            gsi_live = self.connected and (now - self.last_gsi_at) < 35.0
            in_match = gsi_live and self.game_state in ACTIVE_GAME_STATES
            return {
                "backend": "python",
                "serverTime": now,
                "gsiConnected": gsi_live,
                "gsiPacketCount": self.gsi_packet_count,
                "inMatch": in_match,
                "simulationActive": self.simulation_active,
                "matchId": self.match_id,
                "gameState": self.game_state,
                "clockTime": self.clock_time,
                "clockText": format_clock(self.clock_time),
                "paused": self.paused,
                "heroName": self.hero_name,
                "heroDisplayName": hero_display_name(self.hero_name),
                "heroLevel": self.hero_level,
                "heroAlive": self.hero_alive,
                "hasShard": self.has_shard,
                "gold": self.gold,
                "teamName": self.team_name,
                "activePreset": self.active_preset,
                "presetName": self.rules["presets"][self.active_preset]["name"],
                "settings": self.settings,
                "upcoming": self.upcoming_reminders(4),
                "recentAlerts": self.recent_alerts[:15],
                "alertSeq": self.alert_seq,
            }


def run_chen_simulation(engine: CoachEngine, step_delay: float = 2.6) -> None:
    """Fast-forward rehearsal showcasing Chen 00:05 -> 22:05 + GSI rules."""
    with engine.lock:
        if engine.simulation_active:
            return
        engine.simulation_active = True

    def _worker() -> None:
        sim_match_id = f"sim-{int(time.time())}"
        steps = [
            (-60, 600, False, 700, 700, False, {"slot0": {"name": "item_orb_of_frost"}}),
            (-55, 600, False, 700, 700, False, {"slot0": {"name": "item_orb_of_frost"}}),
            (48, 450, False, 720, 720, False, {"slot0": {"name": "item_orb_of_frost"}}),
            (103, 320, False, 760, 760, False, {"slot0": {"name": "item_orb_of_frost"}}),
            (150, 480, False, 800, 800, False, {"slot0": {"name": "item_orb_of_frost"}, "slot1": {"name": "item_magic_stick"}}),
            (170, 520, False, 800, 800, False, {"slot0": {"name": "item_orb_of_frost"}, "slot1": {"name": "item_magic_stick"}}),
            (310, 820, False, 590, 850, True, {"slot0": {"name": "item_orb_of_frost"}, "slot1": {"name": "item_bloodslinger"}}),
            (380, 920, False, 850, 850, False, {"slot0": {"name": "item_orb_of_frost"}, "slot1": {"name": "item_bloodslinger"}}),
            (402, 950, False, 850, 850, False, {"slot0": {"name": "item_orb_of_frost"}, "slot1": {"name": "item_bloodslinger"}}),
            (800, 1280, False, 1100, 1100, False, {"slot0": {"name": "item_orb_of_frost"}, "slot1": {"name": "item_bloodslinger"}}),
            (895, 1450, False, 1150, 1150, False, {"slot0": {"name": "item_orb_of_frost"}, "slot1": {"name": "item_bloodslinger"}}),
            (940, 1520, False, 1200, 1200, False, {"slot0": {"name": "item_orb_of_frost"}, "slot1": {"name": "item_bloodslinger"}}),
            (1325, 2650, True, 1600, 1600, False, {"slot0": {"name": "item_bloodslinger"}, "slot1": {"name": "item_ghost"}}),
            (1370, 2700, True, 1600, 1600, False, {"slot0": {"name": "item_bloodslinger"}, "slot1": {"name": "item_ghost"}}),
        ]
        try:
            for clock_sec, gold, has_shard, hp, max_hp, stunned, items in steps:
                payload = {
                    "map": {
                        "matchid": sim_match_id,
                        "game_state": "DOTA_GAMERULES_STATE_PRE_GAME" if clock_sec < 0 else "DOTA_GAMERULES_STATE_GAME_IN_PROGRESS",
                        "clock_time": clock_sec,
                        "paused": False,
                    },
                    "player": {"gold": gold, "team_name": "radiant"},
                    "hero": {
                        "name": "npc_dota_hero_chen",
                        "level": max(1, min(25, 1 + max(0, clock_sec) // 75)),
                        "alive": True,
                        "health": hp,
                        "max_health": max_hp,
                        "health_percent": int(round((hp / max_hp) * 100)),
                        "stunned": stunned,
                        "aghanims_shard": has_shard,
                    },
                    "items": items,
                }
                engine.process_gsi(payload)
                time.sleep(step_delay)
        finally:
            with engine.lock:
                engine.simulation_active = False

    threading.Thread(target=_worker, name="chen-sim", daemon=True).start()


class QuietThreadingHTTPServer(ThreadingHTTPServer):
    """ThreadingHTTPServer that ignores benign client disconnects (e.g. closing browser tabs)."""

    def handle_error(self, request: Any, client_address: Any) -> None:
        _, exc, _ = sys.exc_info()
        if isinstance(exc, (ConnectionResetError, ConnectionAbortedError, BrokenPipeError)):
            return
        super().handle_error(request, client_address)


def make_request_handler(engine: CoachEngine, speaker: AudioSpeaker, repo_root: Path):
    class CoachHTTPHandler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def handle(self) -> None:
            try:
                super().handle()
            except (ConnectionResetError, ConnectionAbortedError, BrokenPipeError):
                return

        def log_message(self, format: str, *args: Any) -> None:
            # Keep terminal output clean for the player
            return

        def _send_json(self, status: int, data: Any) -> None:
            body = json.dumps(data, ensure_ascii=False).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            self.wfile.write(body)

        def _read_json_body(self) -> Dict[str, Any]:
            raw = b""
            transfer_encoding = str(self.headers.get("Transfer-Encoding") or "").lower()
            if "chunked" in transfer_encoding:
                chunks: List[bytes] = []
                total = 0
                while True:
                    size_line = self.rfile.readline(128).strip()
                    if not size_line:
                        break
                    chunk_size = int(size_line.split(b";", 1)[0], 16)
                    if chunk_size <= 0:
                        self.rfile.readline(128)
                        break
                    total += chunk_size
                    if total > 2 * 1024 * 1024:
                        return {}
                    chunks.append(self.rfile.read(chunk_size))
                    self.rfile.readline(128)
                raw = b"".join(chunks)
            else:
                length = int(self.headers.get("Content-Length") or 0)
                if length <= 0 or length > 2 * 1024 * 1024:
                    return {}
                raw = self.rfile.read(length)
            try:
                parsed = json.loads(raw.decode("utf-8"))
                return parsed if isinstance(parsed, dict) else {}
            except Exception:
                return {}

        def do_OPTIONS(self) -> None:
            self.send_response(HTTPStatus.NO_CONTENT)
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
            self.send_header("Content-Length", "0")
            self.end_headers()

        def do_POST(self) -> None:
            path = urllib.parse.urlparse(self.path).path
            if path in ("/gsi", "/"):
                payload = self._read_json_body()
                alerts = engine.process_gsi(payload)
                self._send_json(HTTPStatus.OK, {"ok": True, "triggered": len(alerts)})
                return

            if path == "/api/settings":
                patch = self._read_json_body()
                state = engine.update_settings(patch)
                speaker.set_enabled(state["settings"].get("pcAudioEnabled", True))
                self._send_json(HTTPStatus.OK, state)
                return

            if path == "/api/test-voice":
                alert = engine.trigger_test_voice()
                self._send_json(HTTPStatus.OK, {"ok": True, "alert": alert})
                return

            if path == "/api/simulate":
                run_chen_simulation(engine)
                self._send_json(HTTPStatus.OK, {"ok": True, "started": True})
                return

            self._send_json(HTTPStatus.NOT_FOUND, {"error": "Not found"})

        def do_GET(self) -> None:
            parsed = urllib.parse.urlparse(self.path)
            path = parsed.path

            if path == "/api/state":
                self._send_json(HTTPStatus.OK, engine.get_state())
                return

            if path == "/api/health":
                self._send_json(HTTPStatus.OK, {"ok": True, "backend": "python"})
                return

            # Static file serving from repo root
            rel_path = urllib.parse.unquote(path.lstrip("/")) or "index.html"
            candidate = (repo_root / rel_path).resolve()
            try:
                candidate.relative_to(repo_root.resolve())
            except ValueError:
                self._send_json(HTTPStatus.FORBIDDEN, {"error": "Forbidden"})
                return

            if not candidate.is_file():
                self._send_json(HTTPStatus.NOT_FOUND, {"error": "File not found"})
                return

            mime, _ = mimetypes.guess_type(str(candidate))
            if candidate.suffix == ".js":
                mime = "application/javascript; charset=utf-8"
            elif candidate.suffix == ".css":
                mime = "text/css; charset=utf-8"
            elif candidate.suffix == ".html":
                mime = "text/html; charset=utf-8"
            elif candidate.suffix == ".json":
                mime = "application/json; charset=utf-8"
            elif candidate.suffix == ".svg":
                mime = "image/svg+xml"
            elif candidate.suffix == ".wav":
                mime = "audio/wav"
            else:
                mime = mime or "application/octet-stream"

            data = candidate.read_bytes()
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", mime)
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-cache")
            self.end_headers()
            self.wfile.write(data)

    return CoachHTTPHandler


def main() -> None:
    parser = argparse.ArgumentParser(description="Dota2 Coach Local GSI Server")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=41234)
    parser.add_argument("--open-browser", action="store_true")
    parser.add_argument("--silent", action="store_true")
    args = parser.parse_args()

    engine = CoachEngine(rules_path=RULES_PATH, settings_path=SETTINGS_PATH)
    speaker = AudioSpeaker(
        REPO_ROOT,
        enabled=engine.settings.get("pcAudioEnabled", True),
        silent_mode=args.silent,
        extra_voices=engine.voice_map(),
    )

    def handle_alert(alert: Dict[str, Any]) -> None:
        tag = "URGENT" if alert.get("priority") == "urgent" else alert["category"]
        print(f"[{alert['clockText']}] ({tag}) {alert['message']}", flush=True)
        speaker.enqueue(
            alert.get("speakText") or alert["message"],
            alert.get("voiceId", ""),
            urgent=(alert.get("priority") == "urgent"),
        )

    engine.on_alert = handle_alert

    handler_cls = make_request_handler(engine, speaker, REPO_ROOT)
    server = QuietThreadingHTTPServer((args.host, args.port), handler_cls)

    url = f"http://{args.host}:{args.port}/"
    print("====================================================", flush=True)
    print("  Dota2 Coach - Win11 自动语音教练已启动！", flush=True)
    print(f"  本地仪表盘：{url}", flush=True)
    print(f"  GSI 监听地址：http://{args.host}:{args.port}/gsi", flush=True)
    print("  提示：本窗口保持打开即可后台自动报点（浏览器可随时关闭）", flush=True)
    print("  按 Ctrl+C 退出", flush=True)
    print("====================================================", flush=True)

    if args.open_browser:
        threading.Timer(0.6, lambda: webbrowser.open(url)).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n正在关闭 Dota2 Coach...", flush=True)
    finally:
        server.server_close()
        speaker.stop()


if __name__ == "__main__":
    main()
