import React, {
    useRef,
    useLayoutEffect,
    useState,
    useEffect,
    useCallback,
} from 'react';
import { FileText, X, Check, ArrowRight, GripVertical, ArrowLeft, GitCompare } from 'lucide-react';
import { toast } from 'react-toastify';

// A simple helper function, can be moved to a utils file
const toTitleCase = (str) => {
    if (typeof str !== 'string' || !str) return '';
    return str
        .replace(/([A-Z])/g, ' $1')
        .replace(/^./, (char) => char.toUpperCase())
        .replace(/_/g, ' ');
};


const InvoiceFormUI = ({
    invoiceId,
    formData,
    fieldConfig,
    errors,
    fileUrl,
    lineItemTableHeaders,
    lineItemColumnProperties,
    onFieldChange,
    onLineItemChange,
    onReject,
    onSendToReconciliation,
    onApproveAndUpload,
    rejectionComment,
    setRejectionComment,
    validateForm,
    canEditInvoice, // New prop for edit permission
    onReconcileWithPO, // New prop for reconcile action
    onBack, // New prop for back button action
}) => {
    const [isDragging, setIsDragging] = useState(false);
    const containerRef = useRef(null);
    const leftPanelRef = useRef(null);
    const formContainerRef = useRef(null);

    // Permission denied message for editing fields and buttons
    const editPermissionMessage = "You do not have permission to edit this invoice.";

    // --- UI-Specific Logic: Panel Resizing ---
    useLayoutEffect(() => {
        const formPanel = formContainerRef.current;
        if (!formPanel) return;
        const resizeObserver = new ResizeObserver(() => { }); // Logic can be added if needed
        resizeObserver.observe(formPanel);
        return () => resizeObserver.disconnect();
    }, []);

    const handleMouseMove = useCallback(
        (e) => {
            if (!isDragging || !containerRef.current || !leftPanelRef.current) return;
            requestAnimationFrame(() => {
                const containerRect = containerRef.current.getBoundingClientRect();
                const newLeftWidthPx = Math.max(
                    400, // Minimum width for left panel
                    Math.min(e.clientX - containerRect.left, containerRect.width - 450) // Maximum width for left panel
                );
                leftPanelRef.current.style.width = `${newLeftWidthPx}px`;
            });
        },
        [isDragging]
    );

    const handleMouseUp = useCallback(() => {
        setIsDragging(false);
        document.body.style.cursor = ''; // Reset cursor
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mouseup', handleMouseUp);
    }, [handleMouseMove]);

    useEffect(() => {
        if (isDragging) {
            document.body.style.cursor = 'col-resize'; // Set resize cursor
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
    // --- End UI-Specific Logic ---

    // --- Reusable Rendering Functions ---
    const renderFormField = (fieldConfigItem) => {
        const { field_name, field_type } = fieldConfigItem;
        const value = formData[field_name] ?? '';
        const error = errors[field_name];
        const isRequired = field_type === 'required'; // This is now mostly for the asterisk, not the emptiness validation
        let inputType = 'text';

        switch (field_type) {
            case 'number':
                inputType = 'number';
                break;
            case 'date':
                inputType = 'date';
                break;
            case 'boolean':
                inputType = 'checkbox';
                break;
            default:
                inputType = 'text';
        }

        const hasError = error && error.trim() !== '';

        return (
            <div
                key={field_name}
                className={`form-field ${hasError ? 'field-error' : ''}`}
            >
                <label htmlFor={field_name} className="field-label">
                    {toTitleCase(field_name)}{' '}
                    {isRequired && <span className="required-asterisk">*</span>}
                </label>
                <div className="field-input-wrapper">
                    {inputType === 'checkbox' ? (
                        <input
                            type="checkbox"
                            id={field_name}
                            name={field_name}
                            checked={!!value}
                            onChange={(e) => onFieldChange(field_name, e.target.checked)}
                            className={hasError ? 'custom-input field-error' : 'custom-input'}
                            disabled={!canEditInvoice} // Disable based on permission
                            title={!canEditInvoice ? editPermissionMessage : `Edit ${toTitleCase(field_name)}`} // Dynamic title
                        />
                    ) : (
                        <input
                            type={inputType}
                            id={field_name}
                            name={field_name}
                            value={value}
                            onChange={(e) => onFieldChange(field_name, e.target.value)}
                            className={hasError ? 'custom-input field-error' : 'custom-input'}
                            disabled={!canEditInvoice} // Disable based on permission
                            title={!canEditInvoice ? editPermissionMessage : `Edit ${toTitleCase(field_name)}`} // Dynamic title
                        />
                    )}
                </div>
                {hasError && (
                    <div className="field-errors">
                        <div className="field-error-message">{error}</div>
                    </div>
                )}
            </div>
        );
    };

    const renderLineItemsTable = () => {
        const lineItems = formData.lineItems || [];
        if (lineItems.length === 0) return null;

        return (
            <div className="table-scroll-container">
                <table className="line-items-table">
                    <thead>
                        <tr>
                            {lineItemTableHeaders.map((headerKey) => (
                                <th
                                    key={headerKey}
                                    // MODIFICATION: Add a dynamic class name to each header for CSS targeting.
                                    className={`col-${headerKey.toLowerCase().replace(/ /g, '-').replace(/_/g, '-')}`}
                                >
                                    {lineItemColumnProperties[headerKey]?.title ||
                                        toTitleCase(headerKey)}
                                    {lineItemColumnProperties[headerKey]?.required && (
                                        <span className="required-asterisk">*</span>
                                    )}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {lineItems.map((item, itemIndex) => (
                            <tr key={itemIndex}>
                                {lineItemTableHeaders.map((headerKey) => {
                                    const fieldValue = item[headerKey] ?? '';
                                    const fieldType =
                                        lineItemColumnProperties[headerKey]?.type === 'number'
                                            ? 'number'
                                            : 'text';
                                    const itemError = errors.lineItems?.[itemIndex]?.[headerKey];
                                    const hasItemError = itemError && itemError.trim() !== '';

                                    // MODIFICATION: Logic to choose between input and textarea
                                    const isDescriptionField = headerKey.toLowerCase() === 'description';

                                    const commonProps = {
                                        value: fieldValue,
                                        onChange: (e) => {
                                            let valueToSet = e.target.value;
                                            if (fieldType === 'number') {
                                                const num = parseFloat(valueToSet);
                                                valueToSet = isNaN(num) ? '' : num;
                                            }
                                            onLineItemChange(itemIndex, headerKey, valueToSet);
                                        },
                                        className: hasItemError ? 'table-input field-error' : 'table-input',
                                        disabled: !canEditInvoice,
                                        title: !canEditInvoice ? editPermissionMessage : `Edit ${toTitleCase(headerKey)} for line item ${itemIndex + 1}`
                                    };

                                    return (
                                        <td
                                            key={`${itemIndex}-${headerKey}`}
                                            className={hasItemError ? 'field-error' : ''}
                                        >
                                            {isDescriptionField ? (
                                                // MODIFICATION: Add a new class `table-textarea` for specific styling
                                                <textarea {...commonProps} className={`${commonProps.className} table-textarea`} rows="1" />
                                            ) : (
                                                <input type={fieldType} {...commonProps} />
                                            )}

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

    const renderInvoicePreview = () => {
        if (!fileUrl) {
            return (
                <div className="placeholder-view">
                    <FileText size={48} />
                    <p>Invoice document not found or loading...</p>
                </div>
            );
        }
        return (
            <iframe
                src={fileUrl}
                title="Invoice Preview"
                className="invoice-iframe"
                style={{ width: '100%', height: '100%', border: 'none' }}
            />
        );
    };

    // Filter general fields to exclude any that are arrays (which will be handled as line items)
    const generalFields = fieldConfig.filter(
        (f) =>
            !f.parent &&
            f.field_type !== "array" &&              // skip arrays by schema
            !Array.isArray(formData[f.field_name])   // skip arrays by data
    );


    const hasRejectionCommentError = errors.rejectionComment && errors.rejectionComment.trim() !== '';

    return (
        <div className="editor-page-container">
            {isDragging && <div className="drag-overlay" />}
            <div className="editor-split-view" ref={containerRef}>
                <div className="editor-panel preview-panel" ref={leftPanelRef}>
                    <div className="panel-header dark-header">
                        <h3 className="panel-title">
                            <FileText size={16} /> Invoice Preview
                        </h3>
                        {/* <div className="panel-badge id-badge">ID : {invoiceId}</div> */}
                    </div>
                    <div className="panel-content preview-content-area">
                        {renderInvoicePreview()}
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
                            {/* <button className="btn btn-secondary" onClick={onBack}>
                                <ArrowLeft size={16} /> Back
                            </button> */}
                            <h3 className="panel-title">Verify Extracted Details</h3>
                        </div>
                        <div className="panel-content form-content-area">
                            <form
                                onSubmit={(e) => e.preventDefault()}
                                className="dynamic-form"
                            >
                                <div className="form-section">
                                    <h4 className="form-section-title">General Details</h4>
                                    <div className="general-fields-grid">
                                        {generalFields.map(renderFormField)}
                                    </div>
                                </div>

                                {/* Render line items table only if lineItems exist and have items */}
                                {formData.lineItems && formData.lineItems.length > 0 && (
                                    <div className="form-section">
                                        <h4 className="form-section-title">Itemized Details</h4>
                                        {renderLineItemsTable()}
                                    </div>
                                )}

                                {/* New Comment Field for Rejection */}
                                <div className="form-section">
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
                                            className={hasRejectionCommentError ? 'custom-input field-error' : 'custom-input'}
                                            rows="4"
                                            placeholder="Enter comments or rejection reason..."
                                            disabled={!canEditInvoice} // Disable based on permission
                                            title={!canEditInvoice ? editPermissionMessage : "Enter comments for the invoice"} // Dynamic title
                                        ></textarea>
                                        {hasRejectionCommentError && (
                                            <div className="field-errors">
                                                <div className="field-error-message">{errors.rejectionComment}</div>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </form>
                        </div>
                        <div className="panel-footer">
                            <button
                                className="btn btn-destructive"
                                onClick={onReject}
                                disabled={!canEditInvoice} // Disable based on permission
                                title={!canEditInvoice ? editPermissionMessage : "Reject this invoice"} // Dynamic title
                            >
                                <X size={16} /> Reject
                            </button>
                            <div className="actions-right">
                                <button
                                    className="btn btn-secondary"
                                    onClick={onSendToReconciliation}
                                    disabled={!canEditInvoice} // Disable based on permission
                                    title={!canEditInvoice ? editPermissionMessage : "Approve and send to reconciliation queue"} // Dynamic title
                                >
                                    <ArrowRight size={16} /> Approve & Send to Reconciliation
                                </button>
                                <button
                                    className="btn btn-secondary"
                                    onClick={onReconcileWithPO}
                                // disabled={!canEditInvoice} // Disable if no PO number
                                >
                                    <GitCompare size={16} /> Reconcile with PO
                                </button>
                                <button
                                    className="btn btn-primary"
                                    onClick={onApproveAndUpload}
                                    disabled={!canEditInvoice} // Disable based on permission
                                    title={!canEditInvoice ? editPermissionMessage : "Approve and upload this invoice"} // Dynamic title
                                >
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

export default InvoiceFormUI;
