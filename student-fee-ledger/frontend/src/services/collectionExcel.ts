import {strToU8, zipSync} from 'fflate';

type CollectionEntry = {
  receiptNumber: string;
  amount: number;
  receivedAt?: string | null;
  reversedAt?: string | null;
  reversalReason?: string | null;
};

export type CollectionReport = {
  branchId: string;
  date: string;
  totalReceived: number;
  totalReversed: number;
  netCollection: number;
  payments: CollectionEntry[];
  reversals: CollectionEntry[];
};

type CellValue = string | number;

const spreadsheetNamespace =
  'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const relationshipsNamespace =
  'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

function escapeXml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function columnName(index: number) {
  let name = '';
  while (index > 0) {
    const remainder = (index - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    index = Math.floor((index - 1) / 26);
  }
  return name;
}

function formatDhakaDateTime(value?: string | null) {
  if (!value) return '';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

function cellXml(reference: string, value: CellValue, styleId?: number) {
  const style = styleId === undefined ? '' : ` s="${styleId}"`;
  if (typeof value === 'number') {
    return `<c r="${reference}"${style} t="n"><v>${value}</v></c>`;
  }

  return `<c r="${reference}"${style} t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
}

function worksheetXml(
  rows: CellValue[][],
  columnWidths: number[],
  options: {boldRows?: number[]; currencyColumns?: number[]; filter?: boolean; freezeHeader?: boolean} = {},
) {
  const columns = columnWidths
    .map(
      (width, index) =>
        `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`,
    )
    .join('');
  const sheetRows = rows
    .map((row, rowIndex) => {
      const cells = row
        .map((value, columnIndex) => {
          const styleId = options.boldRows?.includes(rowIndex)
            ? 1
            : options.currencyColumns?.includes(columnIndex) &&
                typeof value === 'number'
              ? 2
              : undefined;
          return cellXml(
            `${columnName(columnIndex + 1)}${rowIndex + 1}`,
            value,
            styleId,
          );
        })
        .join('');
      return `<row r="${rowIndex + 1}">${cells}</row>`;
    })
    .join('');
  const freezePane = options.freezeHeader
    ? '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>'
    : '';
  const autoFilter = options.filter
    ? `<autoFilter ref="A1:${columnName(columnWidths.length)}${rows.length}"/>`
    : '';

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="${spreadsheetNamespace}"><sheetViews><sheetView showGridLines="0" workbookViewId="0">${freezePane}</sheetView></sheetViews><cols>${columns}</cols><sheetData>${sheetRows}</sheetData>${autoFilter}</worksheet>`;
}

function workbookStylesXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="${spreadsheetNamespace}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
}

function workbookXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="${spreadsheetNamespace}" xmlns:r="${relationshipsNamespace}"><bookViews><workbookView/></bookViews><sheets><sheet name="Summary" sheetId="1" r:id="rId1"/><sheet name="Payments" sheetId="2" r:id="rId2"/><sheet name="Reversals" sheetId="3" r:id="rId3"/></sheets></workbook>`;
}

function workbookRelationshipsXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${relationshipsNamespace}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${relationshipsNamespace}/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="${relationshipsNamespace}/worksheet" Target="worksheets/sheet3.xml"/><Relationship Id="rId4" Type="${relationshipsNamespace}/styles" Target="styles.xml"/></Relationships>`;
}

function contentTypesXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet3.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`;
}

export function createCollectionWorkbook(
  report: CollectionReport,
  branchName: string,
) {
  const summaryRows: CellValue[][] = [
    ['Daily Collection Report'],
    ['Branch', branchName],
    ['Date', report.date],
    [],
    ['Metric', 'Amount (BDT)'],
    ['Total received', report.totalReceived],
    ['Total reversed', report.totalReversed],
    ['Net collection', report.netCollection],
  ];
  const paymentRows: CellValue[][] = [
    ['Receipt Number', 'Amount (BDT)', 'Received At (Dhaka)'],
    ...report.payments.map((payment) => [
      payment.receiptNumber,
      payment.amount,
      formatDhakaDateTime(payment.receivedAt),
    ]),
  ];
  const reversalRows: CellValue[][] = [
    ['Receipt Number', 'Amount (BDT)', 'Reversal Reason', 'Reversed At (Dhaka)'],
    ...report.reversals.map((reversal) => [
      reversal.receiptNumber,
      reversal.amount,
      reversal.reversalReason ?? '',
      formatDhakaDateTime(reversal.reversedAt),
    ]),
  ];
  const files = {
    '[Content_Types].xml': strToU8(contentTypesXml()),
    '_rels/.rels': strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${relationshipsNamespace}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ),
    'xl/workbook.xml': strToU8(workbookXml()),
    'xl/_rels/workbook.xml.rels': strToU8(workbookRelationshipsXml()),
    'xl/styles.xml': strToU8(workbookStylesXml()),
    'xl/worksheets/sheet1.xml': strToU8(
      worksheetXml(summaryRows, [26, 22], {
        boldRows: [0, 4],
        currencyColumns: [1],
      }),
    ),
    'xl/worksheets/sheet2.xml': strToU8(
      worksheetXml(paymentRows, [22, 18, 28], {
        boldRows: [0],
        currencyColumns: [1],
        filter: true,
        freezeHeader: true,
      }),
    ),
    'xl/worksheets/sheet3.xml': strToU8(
      worksheetXml(reversalRows, [22, 18, 40, 28], {
        boldRows: [0],
        currencyColumns: [1],
        filter: true,
        freezeHeader: true,
      }),
    ),
  };
  return zipSync(files, {level: 6});
}

export function downloadCollectionWorkbook(
  report: CollectionReport,
  branchName: string,
) {
  const bytes = createCollectionWorkbook(report, branchName);
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  const file = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  const branchSlug =
    branchName
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-|-$/g, '')
      .toLowerCase() || 'branch';
  link.href = url;
  link.download = `daily-collection-${branchSlug}-${report.date}.xlsx`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
