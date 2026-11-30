import { useState } from 'react'
import type { DocumentProps } from '@react-pdf/renderer'
import type { ReactElement } from 'react'
import { downloadPDF } from '../utils/downloadPDF'

export function usePDFDownload() {
  const [loading, setLoading] = useState(false)

  const download = async (
    documentElement: ReactElement<DocumentProps> | (() => Promise<{ document: ReactElement<DocumentProps>; fallback?: ReactElement<DocumentProps> }>),
    filename: string,
    fallbackDocument?: ReactElement<DocumentProps>
  ) => {
    setLoading(true)
    try {
      let source;
      try {
        source = typeof documentElement === 'function' ? await documentElement() : { document: documentElement, fallback: fallbackDocument };
      } catch {
        alert('The PDF tools could not be loaded. Check your connection and try again.');
        return;
      }
      await downloadPDF(source.document, filename, source.fallback)
    } finally {
      setLoading(false)
    }
  }

  return { downloadPDF: download, loading }
}
