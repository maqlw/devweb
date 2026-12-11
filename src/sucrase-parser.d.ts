// sucrase ships no types for its inner files
declare module "sucrase/dist/index.js" {
  export * from "sucrase";
}
declare module "sucrase/dist/parser/index.js" {
  export function parse(code: string, jsx: boolean, typescript: boolean, flow: boolean): { tokens: { type: number; start: number; end: number }[] };
}
declare module "sucrase/dist/parser/tokenizer/types.js" {
  export const TokenType: Record<string, number>;
}
