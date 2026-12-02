import React from 'react';

interface FormattedLegalDocumentProps {
  text: string;
}

/**
 * Safely formats user-pasted Privacy Policy or Terms of Service text into structured
 * headings, bullet lists, and paragraphs while preserving line breaks (zero dangerouslySetInnerHTML).
 */
export const FormattedLegalDocument: React.FC<FormattedLegalDocumentProps> = ({ text }) => {
  const blocks = text
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  return (
    <div className="py-8 space-y-5 text-sm text-slate-700 leading-relaxed">
      {blocks.map((block, idx) => {
        const lines = block.split('\n').map((l) => l.trimEnd());

        // Single-line heading: markdown #, numbered section "1. Title", or short ALL-CAPS heading
        if (lines.length === 1) {
          const line = lines[0].trim();
          if (/^#{1,3}\s+/.test(line)) {
            return (
              <h2 key={idx} className="text-base font-bold text-slate-900 pt-2">
                {line.replace(/^#{1,3}\s+/, '')}
              </h2>
            );
          }
          if (
            (/^\d+(\.\d+)*[.)]\s+[A-Z]/.test(line) && line.length <= 100) ||
            (line.length >= 4 && line.length <= 80 && line === line.toUpperCase() && /[A-Z]/.test(line))
          ) {
            return (
              <h2 key={idx} className="text-base font-bold text-slate-900 pt-2">
                {line}
              </h2>
            );
          }
        }

        // Bullet list block (all lines start with -, *, or •)
        const bulletPattern = /^([-*•])\s+/;
        if (lines.every((l) => bulletPattern.test(l.trim()))) {
          return (
            <ul key={idx} className="list-disc pl-5 space-y-1.5 text-slate-700">
              {lines.map((l, i) => (
                <li key={i}>{l.trim().replace(bulletPattern, '')}</li>
              ))}
            </ul>
          );
        }

        // Mixed block: heading on first line followed by body or bullets
        const firstLine = lines[0].trim();
        const restLines = lines.slice(1);
        const firstIsHeading =
          /^#{1,3}\s+/.test(firstLine) ||
          (/^\d+(\.\d+)*[.)]\s+[A-Z]/.test(firstLine) && firstLine.length <= 100);

        if (firstIsHeading && restLines.length > 0) {
          const cleanHeading = firstLine.replace(/^#{1,3}\s+/, '');
          const restAreBullets = restLines.every((l) => bulletPattern.test(l.trim()));
          return (
            <section key={idx} className="space-y-2 pt-1">
              <h2 className="text-base font-bold text-slate-900">{cleanHeading}</h2>
              {restAreBullets ? (
                <ul className="list-disc pl-5 space-y-1.5 text-slate-700">
                  {restLines.map((l, i) => (
                    <li key={i}>{l.trim().replace(bulletPattern, '')}</li>
                  ))}
                </ul>
              ) : (
                <p className="whitespace-pre-line">{restLines.join('\n')}</p>
              )}
            </section>
          );
        }

        return (
          <p key={idx} className="whitespace-pre-line">
            {block}
          </p>
        );
      })}
    </div>
  );
};
