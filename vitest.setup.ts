// The HMI starts in the browser's language, which in Node is the machine's.
Object.defineProperty(globalThis.navigator, "languages", { value: ["en-US"], configurable: true });
