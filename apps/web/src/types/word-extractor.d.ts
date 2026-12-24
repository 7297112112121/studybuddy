/**
 * word-extractor 环境声明(库未随包分发类型,ADR-0046 接入):仅登记
 * 实际消费面——extract(Buffer) 解析出 Document 视图,getBody 直出纯文本。
 */
declare module "word-extractor" {
  export default class WordExtractor {
    extract(input: string | Buffer): Promise<{
      getBody(): string;
    }>;
  }
}
