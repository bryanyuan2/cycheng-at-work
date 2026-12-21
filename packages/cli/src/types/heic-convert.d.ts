// heic-convert ships no type definitions; only the call used by the upload pipeline is declared.
declare module "heic-convert" {
  interface ConvertOptions {
    buffer: Uint8Array;
    format: "JPEG" | "PNG";
    quality?: number;
  }
  function convert(options: ConvertOptions): Promise<ArrayBuffer | Uint8Array>;
  export default convert;
}
