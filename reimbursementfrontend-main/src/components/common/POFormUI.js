import React, {
    useRef,
    useLayoutEffect,
    useState,
    useEffect,
    useCallback,
} from 'react';
import { FileText, X, Check, ArrowRight, GripVertical } from 'lucide-react';

// Helper function to convert a string to Title Case
const toTitleCase = (str) => {
    if (typeof str !== 'string' || !str) return '';
    return str
        .replace(/([A-Z])/g, ' $1')
        .replace(/^./, (char) => char.toUpperCase())
        .replace(/_/g, ' ');
};

const POFormUI = ({
    poData,
    invoiceExtractedData,
    fieldConfig,
    poErrors,
    invoiceErrors,
    onInvoiceFieldChange,
    onReject,
    onSendToReconciliation,
    onApproveAndUpload,
    rejectionComment,
    setRejectionComment,
    canEditPO,
    lineItemTableHeaders,
    invoiceLineItemTableHeaders, // Added this new prop
}) => {
    const [isDragging, setIsDragging] = useState(false);
    const containerRef = useRef(null);
    const leftPanelRef = useRef(null);
    const formContainerRef = useRef(null);

    const editPermissionMessage = "You do not have permission to edit this Purchase Order.";

    useLayoutEffect(() => {
        const formPanel = formContainerRef.current;
        if (!formPanel) return;
        const resizeObserver = new ResizeObserver(() => { });
        resizeObserver.observe(formPanel);
        return () => resizeObserver.disconnect();
    }, []);

    const handleMouseMove = useCallback(
        (e) => {
            if (!isDragging || !containerRef.current || !leftPanelRef.current) return;
            requestAnimationFrame(() => {
                const containerRect = containerRef.current.getBoundingClientRect();
                const newLeftWidthPx = Math.max(
                    400,
                    Math.min(e.clientX - containerRect.left, containerRect.width - 450)
                );
                leftPanelRef.current.style.width = `${newLeftWidthPx}px`;
            });
        },
        [isDragging]
    );

    const handleMouseUp = useCallback(() => {
        setIsDragging(false);
        document.body.style.cursor = '';
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mouseup', handleMouseUp);
    }, [handleMouseMove]);

    useEffect(() => {
        if (isDragging) {
            document.body.style.cursor = 'col-resize';
            window.addEventListener('mousemove', handleMouseMove);
            window.addEventListener('mouseup', handleMouseUp);
        }
        return () => {
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mouseup', handleMouseUp);
        };
    }, [isDragging, handleMouseMove, handleMouseUp]);

    const handleDividerMouseDown = (e) => {
        e.preventDefault();
        setIsDragging(true);
    };

    // Renders a single form field with label, input, and error message
    const renderFormField = (fieldName, value, error, onFieldChangeHandler, isEditable, fieldType = 'text') => {
        const isRequiredForDisplay = error && error.trim() !== '';
        const hasError = isRequiredForDisplay && isEditable;

        return (
            <div
                key={`${fieldName}-${isEditable ? 'editable' : 'readonly'}`}
                className={`form-field ${hasError ? 'field-error' : ''}`}
            >
                <label htmlFor={`${fieldName}-${isEditable ? 'editable' : 'readonly'}`} className="field-label">
                    {toTitleCase(fieldName)}{' '}
                    {hasError && <span className="required-asterisk">*</span>}
                </label>
                <input
                    type={fieldType}
                    id={`${fieldName}-${isEditable ? 'editable' : 'readonly'}`}
                    name={fieldName}
                    value={value ?? ''}
                    onChange={(e) => isEditable && onFieldChangeHandler(fieldName, e.target.value)}
                    className={`custom-input ${hasError ? 'field-error' : ''}`}
                    disabled={!isEditable}
                    title={!isEditable ? `${toTitleCase(fieldName)} (read-only)` : `Edit ${toTitleCase(fieldName)}`}
                    readOnly={!isEditable}
                />
                {hasError && (
                    <div className="field-error-message">{error}</div>
                )}
            </div>
        );
    };

    // Renders the general fields for the PO extracted data
    const renderPoExtractedData = () => {
        // Use poData directly, as POEditor.js is now responsible for flattening the data.
        const generalPoFields = Object.entries(poData || {}).filter(
            ([key, value]) => key !== 'lineItems' && !Array.isArray(value) && typeof value !== 'object' && value !== null
        );

        return (
            <>
                <div className="form-section">
                    <h4 className="form-section-title">General Details</h4>
                    <div className="general-fields-grid">
                        {generalPoFields.map(([fieldName, value]) =>
                            renderFormField(fieldName, value, '', null, false, typeof value === 'number' ? 'number' : 'text')
                        )}
                    </div>
                </div>

                {poData?.lineItems && poData.lineItems.length > 0 && (
                    <div className="form-section">
                        <h4 className="form-section-title">Itemized Details</h4>
                        {renderPoLineItemsTable()}
                    </div>
                )}
            </>
        );
    };

    // Renders the line item table for the PO data
    const renderPoLineItemsTable = () => {
        const lineItems = poData?.lineItems || [];
        if (lineItems.length === 0) return null;

        return (
            <div className="table-scroll-container">
                <table className="line-items-table">
                    <thead>
                        <tr>
                            {lineItemTableHeaders.map((headerKey) => (
                                <th key={headerKey}>{toTitleCase(headerKey)}</th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {lineItems.map((item, itemIndex) => (
                            <tr key={itemIndex}>
                                {lineItemTableHeaders.map((headerKey) => (
                                    <td key={`${itemIndex}-${headerKey}`}>
                                        <input
                                            type="text"
                                            value={item[headerKey] ?? ''}
                                            className="table-input"
                                            disabled={true}
                                            readOnly={true}
                                        />
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        );
    };

    // Renders the general fields for the invoice extracted data
    const renderInvoiceExtractedData = () => {
        if (!invoiceExtractedData || Object.keys(invoiceExtractedData).length === 0) {
            return (
                <div className="placeholder-view">
                    <FileText size={48} />
                    <p>No extracted invoice data found.</p>
                </div>
            );
        }

        const generalInvoiceFields = fieldConfig.filter(
            (f) => !f.parent && !Array.isArray(invoiceExtractedData[f.field_name])
        );

        return (
            <div className="invoice-extracted-data-container">
                <div className="form-section">
                    <h4 className="form-section-title">General Details</h4>
                    <div className="general-fields-grid">
                        {generalInvoiceFields.map((config) =>
                            renderFormField(config.field_name, invoiceExtractedData[config.field_name], invoiceErrors[config.field_name], onInvoiceFieldChange, canEditPO, config.field_type)
                        )}
                    </div>
                </div>

                {invoiceExtractedData.lineItems && invoiceExtractedData.lineItems.length > 0 && (
                    <div className="form-section">
                        <h4 className="form-section-title">Itemized Details</h4>
                        {renderInvoiceLineItemsTable()}
                    </div>
                )}
            </div>
        );
    };

    // Renders the line item table for the invoice data
    const renderInvoiceLineItemsTable = () => {
        const lineItems = invoiceExtractedData?.lineItems || [];
        if (lineItems.length === 0) return null;

        const headers = invoiceLineItemTableHeaders; // Using the new prop to get ordered headers
        const hasErrors = invoiceErrors.lineItems && invoiceErrors.lineItems.length > 0;

        return (
            <div className="table-scroll-container">
                <table className="line-items-table">
                    <thead>
                        <tr>
                            {headers.map((headerKey) => (
                                <th key={headerKey}>{toTitleCase(headerKey)}</th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {lineItems.map((item, itemIndex) => (
                            <tr key={itemIndex}>
                                {headers.map((headerKey) => {
                                    const itemError = hasErrors ? invoiceErrors.lineItems?.[itemIndex]?.[headerKey] : null;
                                    const hasItemError = itemError && itemError.trim() !== '';

                                    return (
                                        <td key={`${itemIndex}-${headerKey}`} className={hasItemError ? 'field-error' : ''}>
                                            <input
                                                type="text"
                                                value={item[headerKey] ?? ''}
                                                className={hasItemError ? 'table-input field-error' : 'table-input'}
                                                // disabled={true}
                                                // readOnly={true}
                                            />
                                            {hasItemError && (
                                                <p className="required-message">{itemError}</p>
                                            )}
                                        </td>
                                    );
                                })}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        );
    };

    const hasRejectionCommentError = poErrors.rejectionComment && poErrors.rejectionComment.trim() !== '';

    return (
        <div className="editor-page-container">
            {isDragging && <div className="drag-overlay" />}
            <div className="editor-split-view" ref={containerRef}>
                <div className="editor-panel preview-panel" ref={leftPanelRef}>
                    <div className="panel-header dark-header">
                        <h3 className="panel-title">
                            <FileText size={16} /> Invoice Extracted Data
                        </h3>
                    </div>
                    <div className="panel-content preview-content-area">
                        {renderInvoiceExtractedData()}
                    </div>
                </div>

                <div className="editor-divider" onMouseDown={handleDividerMouseDown}>
                    <div className="divider-handle">
                        <GripVertical size={16} />
                    </div>
                </div>

                <div className="editor-panel form-panel">
                    <div ref={formContainerRef} className="form-wrapper">
                        <div className="panel-header">
                            <h3 className="panel-title">PO Details</h3>
                        </div>
                        <div className="panel-content form-content-area">
                            <div className="dynamic-form">
                                {renderPoExtractedData()}
                                
                                {/* <div className="form-section">
                                    <h4 className="form-section-title">Comments</h4>
                                    <div className={`form-field ${hasRejectionCommentError ? 'field-error' : ''}`}>
                                        <label htmlFor="rejectionComment" className="field-label">
                                            Add Comments
                                            {hasRejectionCommentError && <span className="required-asterisk">*</span>}
                                        </label>
                                        <textarea
                                            id="rejectionComment"
                                            name="rejectionComment"
                                            value={rejectionComment}
                                            onChange={(e) => setRejectionComment(e.target.value)}
                                            className={`custom-input ${hasRejectionCommentError ? 'field-error' : ''}`}
                                            rows="4"
                                            placeholder="Enter comments or rejection reason..."
                                            disabled={!canEditPO}
                                            title={!canEditPO ? editPermissionMessage : "Enter comments"}
                                        ></textarea>
                                        {hasRejectionCommentError && (
                                            <div className="field-error-message">{poErrors.rejectionComment}</div>
                                        )}
                                    </div>
                                </div> */}
                            </div>
                        </div>
                        <div className="panel-footer">
                            <button className="btn btn-destructive" onClick={onReject} disabled={!canEditPO || hasRejectionCommentError}>
                                <X size={16} /> Reject
                            </button>
                            <div className="actions-right">
                                <button className="btn btn-secondary" onClick={onSendToReconciliation} disabled={!canEditPO}>
                                    <ArrowRight size={16} /> Approve & Send to Reconciliation
                                </button>
                                <button className="btn btn-primary" onClick={onApproveAndUpload} disabled={!canEditPO}>
                                    <Check size={16} /> Approve & Upload
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default POFormUI;
