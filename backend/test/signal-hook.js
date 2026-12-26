// Preloaded into the server by deployment.test.js. Windows cannot deliver SIGTERM from
// another process, so the test asks the server to raise it on itself.
process.on('message', (signal) => {
  process.disconnect();
  process.emit(signal, signal);
});
process.channel?.unref();
