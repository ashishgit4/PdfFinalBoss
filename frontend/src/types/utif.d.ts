declare module "utif" {
  type Frame = {width:number; height:number; t256?:number[]; t257?:number[]};
  const UTIF: {
    decode(buffer:ArrayBuffer):Frame[];
    decodeImage(buffer:ArrayBuffer, frame:Frame):void;
    toRGBA8(frame:Frame):Uint8Array;
    encodeImage(buffer:ArrayBufferLike, width:number, height:number):ArrayBuffer;
  };
  export default UTIF;
}
