import { docs_v1 } from 'googleapis';
import { ApiError } from './auth';

type Docs = docs_v1.Docs;

// Execute batch update
export async function executeBatchUpdate(
  docs: Docs,
  documentId: string,
  requests: docs_v1.Schema$Request[]
): Promise<docs_v1.Schema$BatchUpdateDocumentResponse> {
  if (!requests || requests.length === 0) {
    return {};
  }

  try {
    const response = await docs.documents.batchUpdate({
      documentId,
      requestBody: { requests },
    });
    return response.data;
  } catch (error: any) {
    if (error.code === 404) throw new ApiError(`Document not found (ID: ${documentId})`, 404);
    if (error.code === 403) throw new ApiError(`Permission denied for document (ID: ${documentId})`, 403);
    throw new ApiError(`Google API Error: ${error.message}`, 500);
  }
}

// Find text range in document
export async function findTextRange(
  docs: Docs,
  documentId: string,
  textToFind: string,
  instance: number = 1
): Promise<{ startIndex: number; endIndex: number } | null> {
  const res = await docs.documents.get({
    documentId,
    fields: 'body(content(paragraph(elements(startIndex,endIndex,textRun(content))),table))',
  });

  if (!res.data.body?.content) return null;

  let fullText = '';
  const segments: { text: string; start: number; end: number }[] = [];

  const collectText = (content: any[]) => {
    content.forEach((element) => {
      if (element.paragraph?.elements) {
        element.paragraph.elements.forEach((pe: any) => {
          if (pe.textRun?.content && pe.startIndex !== undefined && pe.endIndex !== undefined) {
            fullText += pe.textRun.content;
            segments.push({ text: pe.textRun.content, start: pe.startIndex, end: pe.endIndex });
          }
        });
      }
      if (element.table?.tableRows) {
        element.table.tableRows.forEach((row: any) => {
          row.tableCells?.forEach((cell: any) => {
            if (cell.content) collectText(cell.content);
          });
        });
      }
    });
  };

  collectText(res.data.body.content);
  segments.sort((a, b) => a.start - b.start);

  let foundCount = 0;
  let searchStartIndex = 0;

  while (foundCount < instance) {
    const currentIndex = fullText.indexOf(textToFind, searchStartIndex);
    if (currentIndex === -1) break;

    foundCount++;
    if (foundCount === instance) {
      const targetStart = currentIndex;
      const targetEnd = currentIndex + textToFind.length;
      let currentPos = 0;
      let startIndex = -1;
      let endIndex = -1;

      for (const seg of segments) {
        const segStart = currentPos;
        const segEnd = segStart + seg.text.length;

        if (startIndex === -1 && targetStart >= segStart && targetStart < segEnd) {
          startIndex = seg.start + (targetStart - segStart);
        }
        if (targetEnd > segStart && targetEnd <= segEnd) {
          endIndex = seg.start + (targetEnd - segStart);
          break;
        }
        currentPos = segEnd;
      }

      if (startIndex !== -1 && endIndex !== -1) {
        return { startIndex, endIndex };
      }
    }
    searchStartIndex = currentIndex + 1;
  }

  return null;
}

// Get paragraph range containing index
export async function getParagraphRange(
  docs: Docs,
  documentId: string,
  indexWithin: number
): Promise<{ startIndex: number; endIndex: number } | null> {
  const res = await docs.documents.get({
    documentId,
    fields: 'body(content(startIndex,endIndex,paragraph,table))',
  });

  if (!res.data.body?.content) return null;

  const findParagraph = (content: any[]): { startIndex: number; endIndex: number } | null => {
    for (const element of content) {
      if (element.startIndex !== undefined && element.endIndex !== undefined) {
        if (indexWithin >= element.startIndex && indexWithin < element.endIndex) {
          if (element.paragraph) {
            return { startIndex: element.startIndex, endIndex: element.endIndex };
          }
          if (element.table?.tableRows) {
            for (const row of element.table.tableRows) {
              for (const cell of row.tableCells || []) {
                if (cell.content) {
                  const result = findParagraph(cell.content);
                  if (result) return result;
                }
              }
            }
          }
        }
      }
    }
    return null;
  };

  return findParagraph(res.data.body.content);
}

// Hex to RGB color conversion
export function hexToRgbColor(hex: string): docs_v1.Schema$RgbColor | null {
  if (!hex) return null;
  let hexClean = hex.startsWith('#') ? hex.slice(1) : hex;

  if (hexClean.length === 3) {
    hexClean = hexClean[0] + hexClean[0] + hexClean[1] + hexClean[1] + hexClean[2] + hexClean[2];
  }
  if (hexClean.length !== 6) return null;
  const bigint = parseInt(hexClean, 16);
  if (isNaN(bigint)) return null;

  return {
    red: ((bigint >> 16) & 255) / 255,
    green: ((bigint >> 8) & 255) / 255,
    blue: (bigint & 255) / 255,
  };
}

// Build text style request
export function buildTextStyleRequest(
  startIndex: number,
  endIndex: number,
  style: {
    bold?: boolean;
    italic?: boolean;
    underline?: boolean;
    strikethrough?: boolean;
    fontSize?: number;
    fontFamily?: string;
    foregroundColor?: string;
    backgroundColor?: string;
    linkUrl?: string;
  }
): docs_v1.Schema$Request | null {
  const textStyle: docs_v1.Schema$TextStyle = {};
  const fields: string[] = [];

  if (style.bold !== undefined) { textStyle.bold = style.bold; fields.push('bold'); }
  if (style.italic !== undefined) { textStyle.italic = style.italic; fields.push('italic'); }
  if (style.underline !== undefined) { textStyle.underline = style.underline; fields.push('underline'); }
  if (style.strikethrough !== undefined) { textStyle.strikethrough = style.strikethrough; fields.push('strikethrough'); }
  if (style.fontSize !== undefined) { textStyle.fontSize = { magnitude: style.fontSize, unit: 'PT' }; fields.push('fontSize'); }
  if (style.fontFamily !== undefined) { textStyle.weightedFontFamily = { fontFamily: style.fontFamily }; fields.push('weightedFontFamily'); }
  if (style.foregroundColor !== undefined) {
    const rgb = hexToRgbColor(style.foregroundColor);
    if (rgb) { textStyle.foregroundColor = { color: { rgbColor: rgb } }; fields.push('foregroundColor'); }
  }
  if (style.backgroundColor !== undefined) {
    const rgb = hexToRgbColor(style.backgroundColor);
    if (rgb) { textStyle.backgroundColor = { color: { rgbColor: rgb } }; fields.push('backgroundColor'); }
  }
  if (style.linkUrl !== undefined) { textStyle.link = { url: style.linkUrl }; fields.push('link'); }

  if (fields.length === 0) return null;

  return {
    updateTextStyle: {
      range: { startIndex, endIndex },
      textStyle,
      fields: fields.join(','),
    },
  };
}

// Build paragraph style request
export function buildParagraphStyleRequest(
  startIndex: number,
  endIndex: number,
  style: {
    alignment?: 'START' | 'END' | 'CENTER' | 'JUSTIFIED';
    indentStart?: number;
    indentEnd?: number;
    spaceAbove?: number;
    spaceBelow?: number;
    namedStyleType?: string;
    keepWithNext?: boolean;
  }
): docs_v1.Schema$Request | null {
  const paragraphStyle: docs_v1.Schema$ParagraphStyle = {};
  const fields: string[] = [];

  if (style.alignment !== undefined) { paragraphStyle.alignment = style.alignment; fields.push('alignment'); }
  if (style.indentStart !== undefined) { paragraphStyle.indentStart = { magnitude: style.indentStart, unit: 'PT' }; fields.push('indentStart'); }
  if (style.indentEnd !== undefined) { paragraphStyle.indentEnd = { magnitude: style.indentEnd, unit: 'PT' }; fields.push('indentEnd'); }
  if (style.spaceAbove !== undefined) { paragraphStyle.spaceAbove = { magnitude: style.spaceAbove, unit: 'PT' }; fields.push('spaceAbove'); }
  if (style.spaceBelow !== undefined) { paragraphStyle.spaceBelow = { magnitude: style.spaceBelow, unit: 'PT' }; fields.push('spaceBelow'); }
  if (style.namedStyleType !== undefined) { paragraphStyle.namedStyleType = style.namedStyleType; fields.push('namedStyleType'); }
  if (style.keepWithNext !== undefined) { paragraphStyle.keepWithNext = style.keepWithNext; fields.push('keepWithNext'); }

  if (fields.length === 0) return null;

  return {
    updateParagraphStyle: {
      range: { startIndex, endIndex },
      paragraphStyle,
      fields: fields.join(','),
    },
  };
}
