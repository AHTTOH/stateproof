// Splits "line|line" copy into lines > words > characters so scene drivers can move each glyph.
// Screen readers get the plain sentence; the split glyphs are hidden from them.
import { Fragment, type CSSProperties } from 'react';

export const Split = ({ text, className }: { readonly text: string; readonly className?: string }) => {
  const lines = text.split('|');
  let n = 0;
  return (
    <>
      <span className="jp-sr">{lines.join(' ')}</span>
      <span aria-hidden="true" className={className}>
        {lines.map((line, li) => (
          <span className="ln" key={li}>
            {line.split(' ').map((word, wi, words) => (
              <Fragment key={wi}>
                <span className="w">
                  {[...word].map((ch) => (
                    <span className="ch" key={n} style={{ '--i': n++ } as CSSProperties}>
                      {ch}
                    </span>
                  ))}
                </span>
                {wi < words.length - 1 ? ' ' : null}
              </Fragment>
            ))}
          </span>
        ))}
      </span>
    </>
  );
};
