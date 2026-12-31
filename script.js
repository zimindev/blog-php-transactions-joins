// Real PHP compiled to WebAssembly: https://github.com/seanmorris/php-wasm
// It runs in a separate worker, so an endless loop cannot hang the page
const workerCode = `
  const cdn = 'https://cdn.jsdelivr.net/npm/php-wasm';
  self.document = { baseURI: cdn, addEventListener() {}, querySelector: () => null };
  self.window = self;
  // the library takes one lock for the whole site; every run here is separate
  Object.defineProperty(navigator, 'locks', { value: { request: async (name, ...rest) => rest.at(-1)({ name }) } });

  onmessage = async ({ data: code }) => {
    try {
      // extra extensions are loaded only when the code needs them
      const extensions = [];
      if (/\\bmb_/.test(code)) extensions.push('mbstring');
      if (/sqlite/i.test(code)) extensions.push('sqlite');

      const [{ PhpWeb }, ...sharedLibs] = await Promise.all([
        import(cdn + '@0.2.0/PhpWeb.mjs'),
        ...extensions.map((name) => import(cdn + '-' + name + '@0.2.0/index.mjs')),
      ]);
      const php = new PhpWeb({ version: '8.4', sharedLibs });
      const print = ({ detail }) => postMessage({ text: detail.join('') });
      php.addEventListener('output', print);
      php.addEventListener('error', print);

      await php.binary;

      // stop endless output before it fills the memory
      const { stdout } = php.buffers;
      let bytes = 0;
      const push = stdout.push.bind(stdout);
      stdout.push = (byte) => {
        if (++bytes <= 20000) return push(byte);
        if (bytes === 20001) {
          stdout.flush();
          postMessage({ tooMuch: true });
        }
      };

      postMessage({ started: true });
      await php.run(code);
      postMessage({ done: true });
    } catch (error) {
      postMessage({ failed: String(error) });
    }
  };
`;

const codeField = document.querySelector('#code');
const output = document.querySelector('#output');
const status = document.querySelector('#status');
const workerUrl = URL.createObjectURL(new Blob([workerCode], { type: 'text/javascript' }));
let worker, limit;

function run() {
  worker?.terminate();
  clearTimeout(limit);
  let text = '';
  status.textContent = 'Loading PHP…';

  const finish = (message) => {
    worker.onmessage = null;
    worker.terminate();
    clearTimeout(limit);
    status.textContent = message;
    // HTML is shown in a frame with the sandbox attribute: scripts do not run there
    if (output.tagName === 'IFRAME') output.srcdoc = text;
    else output.textContent = text;
  };

  worker = new Worker(workerUrl, { type: 'module' });
  worker.onerror = () => finish('⛔ PHP did not load. Check the connection');
  worker.onmessage = ({ data }) => {
    if (data.started) {
      status.textContent = 'Running…';
      limit = setTimeout(() => finish('⛔ Stopped: it took longer than 5 seconds'), 5000);
    }
    if (data.text) text += data.text;
    if (data.tooMuch) finish('⛔ Stopped: too much output');
    if (data.failed) finish('⛔ ' + data.failed);
    if (data.done) finish('Done');
  };
  worker.postMessage(codeField.value);
}

document.querySelector('#run').addEventListener('click', run);
codeField.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    run();
  }
});

