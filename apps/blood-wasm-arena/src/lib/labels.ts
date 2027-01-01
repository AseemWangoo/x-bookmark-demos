export const BLOOD_VERSION = "v0.0.30";
export const WASM_SHA256 = "9816805a3cb0f161f4de90f43fbfcb370256de7745673655f9dcf1e28dc6c811";
export const WASM_BYTES = 25677;
export const MEASURED_LABEL = "Measured in this browser";
export const TOKENIZER_NOTE =
  "The extractor is a small tokenizer, not an HTML5 parser.";
export const CREDIT_LINE = "Blood by Anomaly, MIT.";
export const UNOFFICIAL_LINE = "Unofficial demo, not affiliated with Anomaly.";
export const CLAIMS_TITLE = "Publisher claims (not measured here)";
export const CLAIM_TAGLINE = 'Blood README: "A stupidly fast language for building anything"';
export const CLAIM_WASM_SIZE =
  'Blood README: wasm "benchmark module is 25% to 27% smaller than the Rust version after gzip"';
export const CLAIM_FIRECRAWL =
  'Firecrawl Blood port speed claims, including "11x faster than Rust"';
export const TIMING_METHOD =
  "Each timing is the median of 15 measured batches after 3 warm-up batches. Small inputs are repeated so each batch lasts well above timer resolution. Blood time includes UTF-8 encode, copy into wasm memory, extract, copy out, and decode. JS time is this port on the same string, including its own UTF-8 encode.";
