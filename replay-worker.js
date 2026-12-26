importScripts("assets/vendor/seek-bzip.js");

self.addEventListener("message", (event) => {
  try {
    const input = new Uint8Array(event.data.buffer);
    const output = self.SeekBzip.decode(input);
    const exactBuffer = output.buffer.slice(
      output.byteOffset,
      output.byteOffset + output.byteLength,
    );

    self.postMessage({ type: "complete", buffer: exactBuffer }, [exactBuffer]);
  } catch (error) {
    self.postMessage({
      type: "error",
      message: error instanceof Error ? error.message : "无法解压这个文件",
    });
  }
});
