import { useState, useEffect, useRef } from 'react';

const ViewDocumentModal = ({
  isOpen,
  onRequestClose,
  fileUrl,
  fileName = 'Document',
}) => {
  const [isLoading, setIsLoading] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [textContent, setTextContent] = useState(null);
  const [csvData, setCsvData] = useState(null);
  const [effectiveFileType, setEffectiveFileType] = useState(null); // 'pdf', 'image', 'json', 'word', 'excel', 'text', 'csv', 'unsupported', 'error'

  const [displayUrl, setDisplayUrl] = useState('');
  const objectUrlRef = useRef(null);

  const isValidFile = fileUrl && fileUrl !== 'not-found' && fileUrl.trim() !== '';

  // Effect for cleaning up the created object URL
  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen) {
      // Cleanup on modal close
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
      setDisplayUrl('');
      setEffectiveFileType(null);
      setTextContent(null);
      setCsvData(null);
      setIsLoading(true); // Reset for the next time modal opens
      return;
    }

    if (!isValidFile) {
      // Handle invalid file URL immediately
      setIsLoading(false);
      setEffectiveFileType('error');
      return;
    }

    const identifyAndLoadFile = async () => {
      // Reset all states at the beginning of the async operation
      setIsLoading(true);
      setEffectiveFileType(null);
      setTextContent(null);
      setCsvData(null);

      try {
        const response = await fetch(fileUrl);

        if (!response.ok) {
          // Explicitly handle non-2xx responses (like 404)
          setEffectiveFileType('error');
          setDisplayUrl('');
          setTextContent(null);
          setCsvData(null);
          setIsLoading(false);
          return;
        }

        const originalBlob = await response.blob();
        const fileExtension = fileName.split('.').pop().toLowerCase();

        let newBlob = null;
        let identifiedType = 'unsupported';

        if (fileExtension === 'pdf') {
          identifiedType = 'pdf';
          newBlob = new Blob([originalBlob], { type: 'application/pdf' });
        } else if (['png', 'jpg', 'jpeg', 'gif', 'bmp', 'webp'].includes(fileExtension)) {
          identifiedType = 'image';
          newBlob = new Blob([originalBlob], { type: originalBlob.type || `image/${fileExtension}` });
        } else if (fileExtension === 'json') {
          try {
            const fileText = await originalBlob.text();
            const jsonData = JSON.parse(fileText);
            setTextContent(JSON.stringify(jsonData, null, 2));
            identifiedType = 'json';
          } catch (jsonError) {
            identifiedType = 'unsupported';
          }
        } else if (fileExtension === 'csv') {
          identifiedType = 'csv';
          const fileText = await originalBlob.text();
          const parseCSV = (text) => {
            const rows = [];
            let inQuote = false;
            let currentCell = '';
            let currentRow = [];
            for (let i = 0; i < text.length; i++) {
              const char = text[i];
              const nextChar = text[i + 1];
              if (char === '"') {
                if (inQuote && nextChar === '"') {
                  currentCell += '"';
                  i++;
                } else {
                  inQuote = !inQuote;
                }
              } else if (char === ',' && !inQuote) {
                currentRow.push(currentCell.trim());
                currentCell = '';
              } else if (char === '\n' && !inQuote) {
                if (text[i - 1] === '\r') {
                  currentCell = currentCell.slice(0, -1);
                }
                currentRow.push(currentCell.trim());
                rows.push(currentRow);
                currentRow = [];
                currentCell = '';
              } else if (char === '\r' && !inQuote) {
                // Ignore carriage return
              } else {
                currentCell += char;
              }
            }
            if (currentCell || currentRow.length > 0) {
              currentRow.push(currentCell.trim());
              rows.push(currentRow);
            }
            return rows.filter(row => row.some(cell => cell.length > 0));
          };
          const parsedData = parseCSV(fileText);
          setCsvData(parsedData);
        } else if (fileExtension === 'txt') {
          identifiedType = 'text';
          const fileText = await originalBlob.text();
          setTextContent(fileText);
        } else if (['doc', 'docx'].includes(fileExtension)) {
          identifiedType = 'word';
        } else if (['xls', 'xlsx'].includes(fileExtension)) {
          identifiedType = 'excel';
        }

        if (identifiedType === 'unsupported') {
          const headerBuffer = await originalBlob.slice(0, 4).arrayBuffer();
          const headerView = new Uint8Array(headerBuffer);
          const headerText = new TextDecoder('utf-8').decode(headerBuffer);

          if (headerText.startsWith('%PDF')) {
            identifiedType = 'pdf';
            newBlob = new Blob([originalBlob], { type: 'application/pdf' });
          } else if (
            headerView[0] === 0x89 && headerView[1] === 0x50 &&
            headerView[2] === 0x4e && headerView[3] === 0x47
          ) {
            identifiedType = 'image';
            newBlob = new Blob([originalBlob], { type: 'image/png' });
          } else if (headerView[0] === 0xff && headerView[1] === 0xd8) {
            identifiedType = 'image';
            newBlob = new Blob([originalBlob], { type: 'image/jpeg' });
          } else if (headerText.startsWith('GIF')) {
            identifiedType = 'image';
            newBlob = new Blob([originalBlob], { type: 'image/gif' });
          }
        }

        setEffectiveFileType(identifiedType);

        if (newBlob) {
          if (objectUrlRef.current) {
            URL.revokeObjectURL(objectUrlRef.current);
          }
          const newUrl = URL.createObjectURL(newBlob);
          objectUrlRef.current = newUrl;
          setDisplayUrl(newUrl);
        } else {
          setDisplayUrl('');
        }
        setIsLoading(false);

      } catch (error) {
        // Handle network errors (e.g., CORS, offline)
        console.error('Error loading or identifying document:', error);
        setEffectiveFileType('error');
        setDisplayUrl('');
        setTextContent(null);
        setCsvData(null);
        setIsLoading(false);
      }
    };
    identifyAndLoadFile();
  }, [isOpen, fileUrl, fileName, isValidFile]);

  const getFileIcon = (color) => {
    const size = 24;
    switch (effectiveFileType) {
      case 'pdf':
        return <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} fill={color} viewBox="0 0 24 24"><path d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10S17.523 2 12 2zm0 18c-4.411 0-8-3.589-8-8s3.589-8 8-8 8 3.589 8 8-3.589 8-8 8zm-1-12h2v6h-2z" /></svg>;
      case 'image':
        return <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} fill={color} viewBox="0 0 24 24"><path d="M12 2C6.486 2 2 6.486 2 12s4.486 10 10 10 10-4.486 10-10S17.514 2 12 2zm4 11h-2v2h2v-2zm0-4h-2v2h2V9zM8 11H6v2h2v-2zm0-4H6v2h2V7zm8 8h-2v2h2v-2zm0-8h-2v2h2V7z" /></svg>;
      case 'json':
        return <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} fill={color} viewBox="0 0 24 24"><path d="M14 2H6c-1.103 0-2 .897-2 2v16c0 1.103.897 2 2 2h12c1.103 0 2-.897 2-2V8l-6-6zM6 4h7.172L18 8.828V20H6V4zm2 2v2h4V6H8zm0 4v2h8v-2H8zm0 4v2h8v-2H8z" /></svg>;
      case 'word':
        return <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} fill={color} viewBox="0 0 24 24"><path d="M14 2H6c-1.103 0-2 .897-2 2v16c0 1.103.897 2 2 2h12c1.103 0 2-.897 2-2V8l-6-6zM6 4h7.172L18 8.828V20H6V4zm2 2v2h4V6H8zm0 4v2h8v-2H8zm0 4v2h8v-2H8z" /></svg>;
      case 'excel':
        return <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} fill={color} viewBox="0 0 24 24"><path d="M14 2H6c-1.103 0-2 .897-2 2v16c0 1.103.897 2 2 2h12c1.103 0 2-.897 2-2V8l-6-6zM6 4h7.172L18 8.828V20H6V4zm2 2v2h4V6H8zm0 4v2h8v-2H8z" /></svg>;
      case 'text':
      case 'csv':
        return <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} fill={color} viewBox="0 0 24 24"><path d="M14 2H6c-1.103 0-2 .897-2 2v16c0 1.103.897 2 2 2h12c1.103 0 2-.897 2-2V8l-6-6zM6 4h7.172L18 8.828V20H6V4z" /></svg>;
      case 'error': // Icon for file not found
        return <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} fill={color} viewBox="0 0 24 24"><path d="M12 2C6.486 2 2 6.486 2 12s4.486 10 10 10 10-4.486 10-10S17.514 2 12 2zm5 13.59L15.59 17 12 13.41 8.41 17 7 15.59 10.59 12 7 8.41 8.41 7 12 10.59 15.59 7 17 8.41 13.41 12 17 15.59z" /></svg>;
      default:
        return <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} fill={color} viewBox="0 0 24 24"><path d="M14 2H6c-1.103 0-2 .897-2 2v16c0 1.103.897 2 2 2h12c1.103 0 2-.897 2-2V8l-6-6zM6 4h7.172L18 8.828V20H6V4z" /></svg>;
    }
  };

  const getFileTypeText = () => {
    switch (effectiveFileType) {
      case 'pdf': return 'PDF Document';
      case 'image': return 'Image File';
      case 'json': return 'JSON Data';
      case 'word': return 'Word Document';
      case 'excel': return 'Excel Spreadsheet';
      case 'text': return 'Text File';
      case 'csv': return 'CSV Data';
      case 'unsupported': return 'Unsupported File Type';
      case 'error': return 'File Not Found';
      default: return 'Loading...';
    }
  };

  const handleDownload = () => {
    if (isValidFile) {
      const link = document.createElement('a');
      link.href = fileUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  const toggleFullscreen = () => setIsFullscreen(!isFullscreen);

  if (!isOpen) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.4)',
          backdropFilter: 'blur(4px)',
        }}
        onClick={onRequestClose}
      />
      <div
        style={{
          position: 'relative',
          background: 'linear-gradient(180deg, #ffffff 0%, #f9fafb 100%)',
          borderRadius: isFullscreen ? '0' : '1rem',
          boxShadow: '0 25px 50px -12px rgb(0 0 0 / 0.25)',
          border: '1px solid #e5e7eb',
          transition: 'all 0.3s ease',
          width: isFullscreen ? '100%' : '90%',
          maxWidth: isFullscreen ? '100%' : '1000px',
          height: isFullscreen ? '100%' : '85vh',
          margin: isFullscreen ? '0' : '1rem',
          display: 'flex',
          flexDirection: 'column',
          animation: 'scaleIn 0.3s cubic-bezier(0.25, 0.46, 0.45, 0.94)',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '1.5rem 2rem',
            borderBottom: '1px solid #e5e7eb',
            background: 'linear-gradient(135deg, #f9fafb, #ffffff)',
            borderRadius: isFullscreen ? '0' : '1rem 1rem 0 0',
            position: 'relative',
            flexShrink: 0,
          }}
        >
          <div
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: '4px',
              background: 'linear-gradient(90deg, #4f46e5, #10b981, #f59e0b)',
              borderRadius: isFullscreen ? '0' : '1rem 1rem 0 0',
            }}
          />
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            {getFileIcon('#9ca3af')}
            <div>
              <h2
                style={{
                  fontSize: '1.5rem',
                  fontWeight: '700',
                  color: '#1f2937',
                  margin: 0,
                }}
              >
                {fileName}
              </h2>
              <p
                style={{
                  fontSize: '0.875rem',
                  color: '#6b7280',
                  margin: 0,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  fontWeight: '500',
                }}
              >
                {getFileTypeText()}
              </p>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            {isValidFile && !isLoading && effectiveFileType !== 'error' && (
              <>
                <button
                  onClick={toggleFullscreen}
                  style={{
                    padding: '0.75rem',
                    backgroundColor: 'transparent',
                    border: 'none',
                    borderRadius: '0.5rem',
                    cursor: 'pointer',
                    color: '#6b7280',
                  }}
                  title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
                >
                  {isFullscreen ? (
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 16 16"><path d="M12.5 11.5L14 13V3L12.5 1.5H1.5L0 3V13L1.5 14.5H11.5L13 13V11.5L12.5 11.5Z" /></svg>
                  ) : (
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 16 16"><path d="M13.5 1.5L15 0V16L13.5 14.5H1.5L0 16V0L1.5 1.5H13.5ZM13 14H2.5L1.5 13V3L2.5 2H13V14Z" /></svg>
                  )}
                </button>
                <button
                  onClick={handleDownload}
                  style={{
                    padding: '0.75rem',
                    backgroundColor: 'transparent',
                    border: 'none',
                    borderRadius: '0.5rem',
                    cursor: 'pointer',
                    color: '#6b7280',
                  }}
                  title="Download File"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 16 16"><path d="M14 11V14H2V11H0V14C0 14.5523 0.447715 15 1 15H15C15.5523 15 16 14.5523 16 14V11H14ZM13 7H11V2H5V7H3L8 12L13 7Z" /></svg>
                </button>
              </>
            )}
            <button
              onClick={onRequestClose}
              style={{
                padding: '0.75rem',
                backgroundColor: 'transparent',
                border: 'none',
                borderRadius: '0.5rem',
                cursor: 'pointer',
                color: '#6b7280',
              }}
              title="Close"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 16 16"><path d="M14.5 2.5L13.09 1.09L8 6.18L2.91 1.09L1.5 2.5L6.59 7.5L1.5 12.59L2.91 14L8 8.91L13.09 14L14.5 12.59L9.41 7.5L14.5 2.5Z" /></svg>
            </button>
          </div>
        </div>
        {/* Content */}
        <div
          style={{
            position: 'relative',
            flex: 1,
            overflow: 'hidden',
            background: '#f9fafb',
          }}
        >
          {isLoading ? (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <div style={{ textAlign: 'center' }}>
                <div
                  style={{
                    width: '48px',
                    height: '48px',
                    border: '3px solid #e5e7eb',
                    borderTop: '3px solid #4f46e5',
                    borderRadius: '50%',
                    animation: 'spin 1s linear infinite',
                    margin: '0 auto 1rem',
                  }}
                />
                <p style={{ color: '#6b7280', fontSize: '0.875rem' }}>
                  Identifying document...
                </p>
              </div>
            </div>
          ) : effectiveFileType === 'error' ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                height: '100%',
                background: 'linear-gradient(135deg, #f9fafb, #f3f4f6)',
                borderRadius: '0.75rem',
              }}
            >
              <div style={{ textAlign: 'center', padding: '2rem' }}>
                <h3 style={{ fontSize: '1.25rem', fontWeight: '600', color: '#dc2626' }}>
                  File Not Found
                </h3>
                <p style={{ color: '#6b7280', maxWidth: '400px' }}>
                  The document could not be found or could not be loaded. Please ensure the URL is correct.
                </p>
                <button
                  onClick={onRequestClose}
                  style={{
                    background: '#dc2626',
                    color: 'white',
                    padding: '0.75rem 1.5rem',
                    border: 'none',
                    borderRadius: '0.5rem',
                    cursor: 'pointer',
                    marginTop: '1rem',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                  }}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 16 16"><path d="M14.5 2.5L13.09 1.09L8 6.18L2.91 1.09L1.5 2.5L6.59 7.5L1.5 12.59L2.91 14L8 8.91L13.09 14L14.5 12.59L9.41 7.5L14.5 2.5Z" /></svg>
                  <span>Close</span>
                </button>
              </div>
            </div>
          ) : (
            <div style={{ height: '100%', padding: '1.5rem' }}>
              {effectiveFileType === 'pdf' && (
                <iframe
                  src={displayUrl}
                  style={{
                    width: '100%',
                    height: '100%',
                    border: '1px solid #e5e7eb',
                    borderRadius: '0.75rem',
                  }}
                  title="PDF Preview"
                />
              )}
              {effectiveFileType === 'image' && (
                <img
                  src={displayUrl}
                  alt={fileName}
                  style={{
                    maxWidth: '100%',
                    maxHeight: '100%',
                    objectFit: 'contain',
                    display: 'block',
                    margin: 'auto',
                    border: '1px solid #e5e7eb',
                    borderRadius: '0.75rem',
                  }}
                />
              )}
              {effectiveFileType === 'json' && (
                <pre
                  style={{
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-all',
                    height: '100%',
                    overflow: 'auto',
                    padding: '1rem',
                    backgroundColor: '#f8f8f8',
                    borderRadius: '0.75rem',
                    border: '1px solid #e5e7eb',
                    fontFamily: 'monospace',
                  }}
                >
                  {textContent}
                </pre>
              )}
              {effectiveFileType === 'text' && (
                <pre
                  style={{
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-all',
                    height: '100%',
                    overflow: 'auto',
                    padding: '1rem',
                    backgroundColor: '#f8f8f8',
                    borderRadius: '0.75rem',
                    border: '1px solid #e5e7eb',
                    fontFamily: 'monospace',
                  }}
                >
                  {textContent}
                </pre>
              )}
              {effectiveFileType === 'csv' && csvData && (
                <div
                  style={{
                    height: '100%',
                    overflow: 'auto',
                    padding: '1rem',
                    backgroundColor: '#f8f8f8',
                    borderRadius: '0.75rem',
                    border: '1px solid #e5e7eb',
                  }}
                >
                  <table
                    style={{
                      width: '100%',
                      borderCollapse: 'collapse',
                      fontSize: '0.875rem',
                    }}
                  >
                    <thead>
                      {csvData.length > 0 && (
                        <tr style={{ backgroundColor: '#e2e8f0' }}>
                          {csvData[0].map((header, index) => (
                            <th
                              key={index}
                              style={{
                                border: '1px solid #cbd5e1',
                                padding: '0.75rem',
                                textAlign: 'left',
                                fontWeight: '600',
                                color: '#1f2937',
                              }}
                            >
                              {header}
                            </th>
                          ))}
                        </tr>
                      )}
                    </thead>
                    <tbody>
                      {csvData.slice(1).map((row, rowIndex) => (
                        <tr
                          key={rowIndex}
                          style={{
                            backgroundColor: rowIndex % 2 === 0 ? '#f1f5f9' : '#ffffff',
                          }}
                        >
                          {row.map((cell, cellIndex) => (
                            <td
                              key={cellIndex}
                              style={{
                                border: '1px solid #cbd5e1',
                                padding: '0.75rem',
                                color: '#374151',
                              }}
                            >
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {(effectiveFileType === 'word' || effectiveFileType === 'excel' || effectiveFileType === 'unsupported') && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    height: '100%',
                    background: 'linear-gradient(135deg, #f9fafb, #f3f4f6)',
                    borderRadius: '0.75rem',
                  }}
                >
                  <div style={{ textAlign: 'center', padding: '2rem' }}>
                    <h3 style={{ fontSize: '1.25rem', fontWeight: '600' }}>
                      Preview Not Available
                    </h3>
                    <p style={{ color: '#6b7280', maxWidth: '400px' }}>
                      {effectiveFileType === 'word' ? 'Word documents cannot be previewed directly in the browser.' :
                        effectiveFileType === 'excel' ? 'Excel spreadsheets cannot be previewed directly in the browser.' :
                        'This file type cannot be previewed.'}
                      <br /> Please download to view.
                    </p>
                    <button
                      onClick={handleDownload}
                      style={{
                        background: 'linear-gradient(135deg, #4f46e5, #4338ca)',
                        color: 'white',
                        padding: '0.75rem 1.5rem',
                        border: 'none',
                        borderRadius: '0.5rem',
                        cursor: 'pointer',
                        marginTop: '1rem',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                      }}
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 16 16"><path d="M14 11V14H2V11H0V14C0 14.5523 0.447715 15 1 15H15C15.5523 15 16 14.5523 16 14V11H14ZM13 7H11V2H5V7H3L8 12L13 7Z" /></svg>
                      <span>Download File</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ViewDocumentModal;
