import React, { useCallback } from 'react';
import { FileText } from 'lucide-react';

// A simple helper function, can be moved to a utils file
const toTitleCase = (str) => {
    if (typeof str !== 'string' || !str) return '';
    return str
        .replace(/([A-Z])/g, ' $1')
        .replace(/^./, (char) => char.toUpperCase())
        .replace(/_/g, ' ');
};

const InvoiceDataDisplayUI = ({
    formData, // This will be invoiceFormData
    fieldConfig, // This will be field config relevant to invoices
    errors,
    invoiceId, // Pass invoiceId for display
    lineItemTableHeaders,
    lineItemColumnProperties,
}) => {
    // --- Reusable Rendering Functions ---
    const renderFormField = (fieldConfigItem) => {
        const { field_name, field_type } = fieldConfigItem;
        // Safely access value from formData, defaulting to empty string
        const value = formData?.[field_name] ?? ''; 
        const error = errors[field_name];
        const hasError = error && error.trim() !== '';

        let displayValue = value;
        if (field_type === 'boolean') {
            displayValue = value ? 'Yes' : 'No';
        } else if (field_type === 'date' && value) {
            try {
                displayValue = new Date(value).toLocaleDateString('en-GB');
            } catch (e) {
                displayValue = value; // Fallback if date is invalid
            }
        }

        return (
            <div
                key={field_name}
                className={`form-field ${hasError ? 'field-error' : ''}`}
            >
                <label className="field-label">
                    {toTitleCase(field_name)}
                </label>
                <div className="field-input-wrapper">
                    <input
                        type="text" // Always text for display
                        value={displayValue}
                        className="custom-input read-only"
                        readOnly
                        title={toTitleCase(field_name)}
                    />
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
                                <th key={headerKey}>
                                    {lineItemColumnProperties[headerKey]?.title ||
                                        toTitleCase(headerKey)}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {lineItems.map((item, itemIndex) => (
                            <tr key={itemIndex}>
                                {lineItemTableHeaders.map((headerKey) => {
                                    const fieldValue = item[headerKey] ?? '';
                                    const itemError = errors.lineItems?.[itemIndex]?.[headerKey];
                                    const hasItemError = itemError && itemError.trim() !== '';

                                    return (
                                        <td
                                            key={`${itemIndex}-${headerKey}`}
                                            className={hasItemError ? 'field-error' : ''}
                                        >
                                            <input
                                                type="text" // Always text for display
                                                value={fieldValue}
                                                className="table-input read-only"
                                                readOnly
                                                title={`${toTitleCase(headerKey)} for line item ${itemIndex + 1}`}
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

    // Safely filter general fields, ensuring formData is not null/undefined
    const generalFields = fieldConfig.filter(
        (f) => !f.parent && formData && !Array.isArray(formData[f.field_name])
    );

    if (!formData || Object.keys(formData).length === 0) {
        return (
            <div className="placeholder-view">
                <FileText size={48} />
                <p>No Invoice data available for display.</p>
            </div>
        );
    }

    return (
        <div className="form-wrapper">
            <div className="panel-header dark-header">
                <h3 className="panel-title">Extracted Invoice Details</h3>
                {invoiceId && <div className="panel-badge id-badge">ID : {invoiceId}</div>}
            </div>
            <div className="panel-content form-content-area">
                <form onSubmit={(e) => e.preventDefault()} className="dynamic-form">
                    <div className="form-section">
                        <h4 className="form-section-title">General Details</h4>
                        <div className="general-fields-grid">
                            {generalFields.map(renderFormField)}
                        </div>
                    </div>

                    {formData.lineItems && formData.lineItems.length > 0 && (
                        <div className="form-section">
                            <h4 className="form-section-title">Itemized Details</h4>
                            {renderLineItemsTable()}
                        </div>
                    )}

                    {/* Display comments if available, read-only */}
                    {formData.comments && (
                        <div className="form-section">
                            <h4 className="form-section-title">Comments</h4>
                            <div className="form-field">
                                <label htmlFor="invoiceComments" className="field-label">
                                    Invoice Comments
                                </label>
                                <textarea
                                    id="invoiceComments"
                                    name="invoiceComments"
                                    value={formData.comments}
                                    className="custom-input read-only"
                                    rows="4"
                                    readOnly
                                    title="Invoice Comments"
                                ></textarea>
                            </div>
                        </div>
                    )}
                </form>
            </div>
        </div>
    );
};

export default InvoiceDataDisplayUI;
