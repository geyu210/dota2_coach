let intervalId = null;

self.addEventListener("message", (event) => {
  const command = event.data?.command;
  if (command === "start") {
    if (intervalId !== null) {
      clearInterval(intervalId);
    }
    const ms = Number(event.data?.intervalMs) || 250;
    intervalId = setInterval(() => {
      self.postMessage({ type: "tick", now: Date.now() });
    }, ms);
  } else if (command === "stop") {
    if (intervalId !== null) {
      clearInterval(intervalId);
      intervalId = null;
    }
  }
});
