import { countTokens } from "gpt-tokenizer/encoding/o200k_base";

export function utf8Bytes(text: string): number {
  return new TextEncoder().encode(text).length;
}

export function o200kTokens(text: string): number {
  return countTokens(text);
}

export function measureOutput(text: string): { bytes: number; tokens: number } {
  return { bytes: utf8Bytes(text), tokens: o200kTokens(text) };
}
