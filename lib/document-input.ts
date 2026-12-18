import pdf from 'pdf-parse';
import mammoth from 'mammoth';
import { ToolError } from './free-ai';

export const MAX_FILE_BYTES = 4 * 1024 * 1024;
export const MAX_DOCUMENT_CHARS = 60_000;

export async function readDocument(file: File | null): Promise<{ text: string; pages: number; isPdf: boolean }> {
  if (!file) throw new ToolError('MISSING_FILE', 400, '请选择 PDF 或 Word 文件。', 'Select a PDF or Word document.');
  if (file.size > MAX_FILE_BYTES) throw new ToolError('FILE_TOO_LARGE', 413, '当前版本支持最大4MB的文件，请拆分后上传。', 'The current limit is 4MB. Split the document before uploading.');
  const isPdf = file.name.toLowerCase().endsWith('.pdf');
  const isDocx = file.name.toLowerCase().endsWith('.docx');
  if (!isPdf && !isDocx) throw new ToolError('UNSUPPORTED_FILE', 400, '仅支持 PDF 和 Word .docx 文件。', 'Only PDF and Word .docx files are supported.');
  const bytes = await file.arrayBuffer();
  let text = '', pages = 0;
  try {
    if (isPdf) {
      // pdf.js relies on copying slice semantics. Buffer.slice() aliases its input.
      const parse = pdf as unknown as (input: Uint8Array, options: pdf.Options) => Promise<pdf.Result>;
      let rendered = 0;
      const data = await parse(new Uint8Array(bytes), { max: 51, pagerender: async (page: any) => {
        const content = await page.getTextContent();
        let y: number | undefined;
        let line = '';
        for (const item of content.items) {
          if (y !== undefined && item.transform[5] !== y) line += '\n';
          line += item.str;
          y = item.transform[5];
        }
        rendered++;
        return `\n[PAGE ${page.pageNumber}]\n${line}\n`;
      } });
      text = data.text; pages = data.numpages;
      // pdf-parse swallows individual page failures. Reject partial results.
      if (pages <= 50 && rendered !== pages) throw new Error('Incomplete PDF');
    } else {
      text = (await mammoth.extractRawText({ buffer: Buffer.from(bytes) })).value;
      text = `[SECTION: Word document; page numbers unavailable]\n${text}`;
    }
  } catch { throw new ToolError('INVALID_DOCUMENT', 422, '无法读取文件，请上传完整的文本型 PDF 或 .docx；扫描件需先识别文字。', 'The document could not be read. Use a valid text PDF or .docx; scanned files require OCR.'); }
  const tooLong = text.length > MAX_DOCUMENT_CHARS;
  if (tooLong || pages > 50) {
    const both = tooLong && pages > 50;
    const zh = both ? 'PDF 超过 50 页且文字超过 6 万字符。' : tooLong ? '文字超过 6 万字符。' : 'PDF 超过 50 页。';
    const en = both ? 'PDF exceeds both 50 pages and 60,000 characters.' : tooLong ? 'Text exceeds 60,000 characters.' : 'PDF exceeds 50 pages.';
    throw new ToolError('DOCUMENT_TOO_LONG', 413, zh + '请按章节拆分。本次未生成分析结果。', en + ' Split it by section. No partial analysis was performed.',
      both ? 'LIMIT_BOTH' : tooLong ? 'LIMIT_CHARS' : 'LIMIT_PAGES');
  }
  if (text.replace(/^\[(?:PAGE \d+|SECTION: Word document; page numbers unavailable)\]$/gm, '').trim().length < 80) throw new ToolError('NO_DOCUMENT_TEXT', 422, '文件中没有足够的可读取文字，请先识别扫描件文字。', 'The document contains too little readable text. Run OCR first.');
  return { text, pages, isPdf };
}
