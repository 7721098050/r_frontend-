import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
    Trash2,
    PlusCircle,
    Download,
    X,
    MessageSquare,
    UploadCloud,
    Eye,
    Save,
    Info,
    Loader2
} from 'lucide-react';
import { useSelector } from 'react-redux';
import { toast, ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import axios from 'axios';
import { useLocation, useNavigate } from 'react-router-dom';

// Mocking the external components as they are not provided in the original code
import ViewDocumentModal from '../View/ViewDocumentModal';
import TableComponent from '../common/TableComponent';

const BILL_TYPES = ['Travel', 'Supplies', 'Food', 'Software', 'Other'];
const MAX_FILE_SIZE_MB = 10;
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;

/**
 * Mocking a simple decryption function. In a real app, this would use a more robust
 * encryption/decryption library. This function simply returns the value as is.
 * @param {string} encryptedId The encrypted ID from the URL.
 * @returns {string} The decrypted ID.
 */
const decryptId = (encryptedId) => {
    // In a real scenario, this would decrypt a real ID.
    // For this demonstration, we assume the ID is just the raw value.
    return encryptedId;
};

/**
 * Main component for creating and managing a new reimbursement request.
 * This component handles:
 * - Loading an existing request for editing based on a URL parameter.
 * - Generating a new request ID only when the user first adds a bill or line item.
 * - Auto-saving data as a draft.
 * - Uploading files to the server and associating them with the request.
 * - Adding, updating, and "soft-deleting" line items.
 * - Submitting the request for approval.
 * - Providing a "Save as Draft" button for manual saving.
 */
const NewRequest = () => {
    const location = useLocation();
    const navigate = useNavigate();
    // Get user from Redux store
    const user = useSelector(state => state.auth.user);
    const token = user?.token;

    // State for managing the request and its associated data
    const [currentRequestId, setCurrentRequestId] = useState(null);
    const [requestDetails, setRequestDetails] = useState({
        overallComments: '',
        approver: '',
        attachedBills: [],
    });
    const [lineItems, setLineItems] = useState([]);

    // UI state
    const [activeTab, setActiveTab] = useState('details');
    const [isDocumentModalOpen, setIsDocumentModalOpen] = useState(false);
    const [selectedFileForModal, setSelectedFileForModal] = useState(null);
    const [isDraggingOver, setIsDraggingOver] = useState(false);
    const [isLoading, setIsLoading] = useState(false); // For submission
    const [isSaving, setIsSaving] = useState(false); // For draft saving
    const [isPageLoading, setIsPageLoading] = useState(true);

    const fileInputRef = useRef(null);

    // =====================================
    // Data Fetching & Persistence (Load Draft/Existing Request)
    // =====================================

    /**
     * Fetches an existing request and its details based on a URL ID.
     * This is triggered when a user clicks 'Edit' from the RequestList page.
     */
    const loadExistingRequest = useCallback(async (requestId) => {
        if (!user?.user_id || !token) {
            toast.error("Authentication information is missing.");
            setIsPageLoading(false);
            return;
        }

        try {
            const config = { headers: { Authorization: `Bearer ${token}` } };
            // Fetch main request details
            const requestResponse = await axios.get(`/api/v1/tables/reimb_requests`, {
                ...config,
                params: {
                    request_id: `eq.${existingRequest.request_id}`,
                }
            });

            if (requestResponse.data.length === 0) {
                toast.error("Request not found. Starting a new one.");
                return;
            }

            const existingRequest = requestResponse.data[0];
            setCurrentRequestId(existingRequest.request_id);

            // Fetch associated line items and bills in parallel
            // Fetch associated line items and bills in parallel
            const [billsResponse, detailsResponse] = await Promise.all([
                axios.get(`/api/v1/tables/reimb_docs`, {
                    ...config,
                    params: {
                        request_id: `eq.${existingRequest.request_id}`
                    }
                }),
                axios.get(`/api/v1/tables/reimb_details`, {
                    ...config,
                    params: {
                        request_id: `eq.${existingRequest.request_id}`
                    }
                })
            ]);

            // ✅ filter in frontend instead
            setRequestDetails(prev => ({
                ...prev,
                approver: existingRequest.approver || '',
                overallComments: existingRequest.overallComments || '',
                attachedBills: billsResponse.data
                    .filter(bill => bill.status !== "cancel")
                    .map(bill => ({
                        id: bill.doc_id,
                        doc_id: bill.doc_id,
                        name: bill.doc_path.split('/').pop(),
                        url: `/api/files/${user.tenantId}/${bill.doc_path.split('/').pop()}`,
                        isPending: false,
                    }))

            }));

            setLineItems(detailsResponse.data
                .filter(item => item.status !== "cancel")
                .map(item => ({
                    ...item,
                    id: item.detail_id,
                    detail_id: item.detail_id,
                    billType: item.category,
                    requesterComments: item.requester_comments,
                    vendor: item.vendor_name,
                    date: item.bill_date,
                    amount: item.expense_amount,
                    billNo: item.bill_no,
                    isNew: false,
                }))
            );

            toast.success('Successfully loaded request for editing!');
        } catch (error) {
            console.error("Error loading request:", error);
            toast.error("Failed to load request. Please try again.");
        } finally {
            setIsPageLoading(false);
        }
    }, [user, token]);

    const BillCard = ({ bill, user, token, openDocumentViewModal, removeAttachedBill }) => {
        const [previewUrl, setPreviewUrl] = React.useState(null);

        React.useEffect(() => {
            let active = true;

            const loadPreview = async () => {
                try {
                    if (bill.isPending && bill.file) {
                        // Local file
                        setPreviewUrl(URL.createObjectURL(bill.file));
                    } else if (bill.doc_path) {
                        // Existing file → secure fetch
                        const response = await axios.get(
                            `/api/files/${bill.doc_path.split('/').pop()}`,
                            {
                                headers: { Authorization: `Bearer ${token}` },
                                responseType: 'blob',
                            }
                        );
                        if (active) {
                            setPreviewUrl(URL.createObjectURL(response.data));
                        }
                    }
                } catch (err) {
                    console.error("Preview fetch failed:", err);
                    if (active) setPreviewUrl(null);
                }
            };

            loadPreview();
            return () => { active = false };
        }, [bill, user.tenantId, token]);

        return (
            <div className="bill-card">
                <img
                    src={
                        previewUrl ||
                        `https://placehold.co/400x300/e0e0e0/555555?text=Preview+Not+Available`
                    }
                    alt={bill.name}
                    className="bill-preview-img"
                />
                <div className="bill-info">
                    <p className="bill-name">{bill.name}</p>
                </div>
                <div className="bill-overlay">
                    <button
                        onClick={() => openDocumentViewModal(bill)}
                        className="bill-view-button"
                        title="View Bill"
                    >
                        <Eye className="w-5 h-5" />
                    </button>
                    <button
                        onClick={(e) => {
                            e.stopPropagation();
                            removeAttachedBill(bill.id, bill.doc_id);
                        }}
                        className="bill-view-button text-red-500 hover:text-red-700"
                        title="Remove Bill"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>
            </div>
        );
    };

    /**
     * Handles the initial page load logic. It checks for a URL parameter
     * to determine if a user is editing an existing request.
     */
    useEffect(() => {
        const queryParams = new URLSearchParams(location.search);
        const encryptedId = queryParams.get('id');

        if (encryptedId) {
            const requestId = decryptId(encryptedId);
            loadExistingRequest(requestId);
        } else {
            // No ID in URL, start a new request process
            setIsPageLoading(false);
        }
    }, [location.search, loadExistingRequest]);


    /**
     * Creates a new request entry in the database.
     * This is called automatically when the first bill or line item is added.
     * @returns {number | null} The new request ID or null on failure.
     */
    const createNewDraftRequest = async () => {
        // ✅ If already created, don’t create again
        if (currentRequestId) {
            loadExistingRequest(currentRequestId);
        }
        try {
            const payload = {
                tenant_id: user.tenantId,
                request_date: new Date().toISOString(),
                requester_id: user.user_id,
                stage: 'New',
                status: 'Draft',
                requested_amt: 0,
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
            };

            const response = await axios.post('/api/v1/tables/reimb_requests', payload, {
                headers: { Authorization: `Bearer ${token}` }
            });

            let newRequestId = response.data?.request_id || response.data?.id;

            // If ID missing, fetch it back (like Signup)
            if (!newRequestId) {
                const getRes = await axios.get(`/api/v1/tables/reimb_requests`, {
                    headers: { Authorization: `Bearer ${token}` },
                    params: {
                        tenant_id: `eq.${user.tenantId}`,
                        requester_id: `eq.${user.user_id}`,
                        status: `eq.Draft`
                    }
                });

                if (Array.isArray(getRes.data) && getRes.data.length > 0) {
                    const latest = getRes.data.sort((a, b) =>
                        new Date(b.created_at) - new Date(a.created_at)
                    )[0];
                    newRequestId = latest.request_id || latest.id;
                }
            }

            if (newRequestId) {
                setCurrentRequestId(newRequestId);
                toast.info(`Draft request created (ID: ${newRequestId}).`);
                return newRequestId;
            } else {
                throw new Error('Failed to fetch new request ID');
            }
        } catch (error) {
            console.error('Error creating new request:', error);
            toast.error('Failed to create a new draft request.');
            return null;
        }
    };


    /**
     * Updates the main request record in the database.
     * @param {number} requestId - The ID of the request to update.
     * @param {object} payload - The data to patch to the request record.
     */
    const updateRequest = async (requestId, payload) => {
        try {
            const response = await axios.patch(`/api/v1/tables/reimb_requests`, payload, {
                headers: { Authorization: `Bearer ${token}` },
                params: { request_id: `eq.${requestId}` }
            });

            if (response.status !== 200) {
                throw new Error(`Failed to update request: ${response.status}`);
            }
            console.log("Request updated successfully.");
        } catch (error) {
            console.error("Error updating request:", error);
            throw error;
        }
    };

    // =====================================
    // File Upload and State Management
    // =====================================

    const validateFile = (file) => {
        const allowedTypes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
        const errors = [];
        if (!allowedTypes.includes(file.type)) {
            errors.push('Invalid file type. Only PDF, JPG, JPEG, and PNG files are allowed.');
        }
        if (file.size > MAX_FILE_SIZE_BYTES) {
            errors.push(`File size exceeds ${MAX_FILE_SIZE_MB}MB limit.`);
        }
        return errors;
    };

    const addPendingFiles = useCallback(async (files) => {
        if (isSaving || isLoading) {
            toast.info("A save operation is already in progress.");
            return;
        }

        const newPendingBills = Array.from(files)
            .filter(file => {
                const errors = validateFile(file);
                if (errors.length > 0) {
                    errors.forEach(error => toast.error(`File "${file.name}": ${error}`));
                    return false;
                }
                return true;
            })
            .map(file => ({
                id: Date.now() + Math.random(), // A temporary client-side ID
                name: file.name,
                type: file.type,
                file: file, // Store the actual File object
                isPending: true, // Mark as pending for upload
            }));

        if (newPendingBills.length === 0) return;

        // Add to state and trigger auto-save
        setRequestDetails(prev => ({
            ...prev,
            attachedBills: [...prev.attachedBills, ...newPendingBills]
        }));
    }, [isSaving, isLoading]);

    const handleBillUpload = async (e) => {
        const files = e.target.files;
        if (!files || files.length === 0) return;

        let reqId = currentRequestId;

        // ✅ Create new request only if we don’t already have one
        if (!reqId) {
            reqId = await createNewDraftRequest();
            if (!reqId) {
                toast.error("Failed to create a new reimbursement request.");
                return;
            }
            setCurrentRequestId(reqId);
        }

        for (const file of files) {
            const errors = validateFile(file);
            if (errors.length > 0) {
                errors.forEach(error => toast.error(`File "${file.name}": ${error}`));
                continue;
            }

            const tempBill = {
                id: Date.now() + Math.random(),
                name: file.name,
                type: file.type,
                file,
                isPending: true,
            };

            // Show file in UI immediately
            setRequestDetails(prev => ({
                ...prev,
                attachedBills: [...prev.attachedBills, tempBill]
            }));

            // ✅ Upload using the same request id
            await uploadAndSaveDocument(tempBill, reqId);
        }

        e.target.value = null; // Reset file input
    };


    // Drag-and-drop handlers
    const handleDragOver = (e) => {
        e.preventDefault();
        setIsDraggingOver(true);
    };

    const handleDragLeave = (e) => {
        e.preventDefault();
        setIsDraggingOver(false);
    };

    const handleDrop = (e) => {
        e.preventDefault();
        setIsDraggingOver(false);
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            addPendingFiles(e.dataTransfer.files);
        }
    };

    /**
     * Fetches line items for a given document ID and adds them to the state.
     * @param {number} docId The ID of the document.
     * @param {number} requestId The ID of the request.
     */
    const fetchLineItemsForDocument = async (docId, requestId) => {
        if (!docId || !requestId) {
            console.warn("Skipping fetchLineItemsForDocument: missing docId or requestId");
            return;
        }

        try {
            const res = await axios.get(
                `/api/v1/tables/reimb_details?doc_id=eq.${docId}&request_id=eq.${requestId}&status=ne.Cancelled`,
                { headers: { Authorization: `Bearer ${token}` } }
            );
            return res.data;
        } catch (error) {
            console.error("Error fetching line items:", error);
        }
    };


    /**
     * Uploads a file and saves its metadata to the reimb_docs table.
     * After saving, it fetches line items from a mock extraction API and adds them.
     * @param {object} bill - The bill object to upload.
     * @param {number} requestId - The ID of the parent request.
     */
    const uploadAndSaveDocument = useCallback(async (bill, requestId) => {
        const formData = new FormData();
        formData.append('file', bill.file);
        formData.append('tenant_id', user.tenantId);
        formData.append('requestId', requestId);

        try {
            // Step 1: Upload file
            const uploadRes = await axios.post(`/api/uploaddoc`, formData, {
                headers: {
                    'Content-Type': 'multipart/form-data',
                    Authorization: `Bearer ${token}`,
                },
            });

            const uploadedFilePath = uploadRes.data.filepath;

            // Step 2: Insert document record
            const docPayload = {
                tenant_id: user.tenantId,
                request_id: requestId,
                doc_path: uploadedFilePath,
                doc_type: bill.type,
                uploaded_by: user.user_id,
                uploaded_at: new Date().toISOString(),
                status: 'active',
            };

            const docResponse = await axios.post(`/api/v1/tables/reimb_docs`, docPayload, {
                headers: { Authorization: `Bearer ${token}` }
            });

            if (docResponse.status === 201) {
                const newDocId = docResponse.data.doc_id;

                // ✅ Update state
                setRequestDetails(prev => ({
                    ...prev,
                    attachedBills: prev.attachedBills.map(b =>
                        b.id === bill.id
                            ? {
                                ...b,
                                id: newDocId,
                                doc_id: newDocId,
                                url: `/api/files/${user.tenantId}/${uploadedFilePath.split('/').pop()}`,
                                isPending: false,
                            }
                            : b
                    ),
                }));

                // ✅ Fetch line items only if docId exists
                if (newDocId) {
                    await fetchLineItemsForDocument(newDocId, requestId);
                }

                toast.success(`File "${bill.name}" uploaded and saved.`);
            }
        } catch (error) {
            console.error(`Error uploading or saving bill ${bill.name}:`, error);
            toast.error(`Failed to upload or save bill: ${bill.name}`);
        }
    }, [user, token, fetchLineItemsForDocument]);


    // =====================================
    // Line Item Actions
    // =====================================

    const saveLineItem = useCallback(async (item, requestId) => {
        try {
            const payload = {
                request_id: requestId,
                tenant_id: user.tenantId,
                bill_no: item.billNo || null,
                category: item.billType || null,
                vendor_name: item.vendor || null,
                bill_date: item.date || null,
                expense_amount: parseFloat(item.amount) || 0,
                requester_comments: item.requesterComments || null,
                entry_type: 'Manual',
                status: 'Draft',
            };

            const response = await axios.post(`/api/v1/tables/reimb_details`, payload, {
                headers: { Authorization: `Bearer ${token}` }
            });

            if (response.status === 201) {
                toast.success('Line item saved successfully!');
                setLineItems(prev => prev.map(i =>
                    i.id === item.id ? { ...i, id: response.data.detail_id, detail_id: response.data.detail_id, isNew: false, status: 'Draft' } : i
                ));
            }
        } catch (error) {
            console.error("Error saving line item:", error);
            toast.error("Failed to save line item.");
            throw error; // Re-throw to halt the main save process
        }
    }, [token, user]);

    const handleLineItemChange = useCallback((id, field, value) => {
        setLineItems(prev =>
            prev.map(item =>
                item.id === id ? { ...item, [field]: value, isNew: true } : item
            )
        );
        // The user's input will be automatically saved via a separate debounce/effect.
        // For now, let's just update the state. The auto-save will handle persistence.
    }, []);

    const addLineItem = useCallback(async () => {
        if (isSaving || isLoading) {
            toast.info("A save operation is already in progress.");
            return;
        }

        const newId = Date.now() + Math.random();
        setLineItems(prev => [
            ...prev,
            { id: newId, billNo: '', billType: '', vendor: '', date: '', amount: '', requesterComments: '', isNew: true }
        ]);
        toast.info('New line item added. It will be saved automatically.');
        // This will trigger the auto-save on the next render cycle with the `lineItems` dependency.
    }, [isSaving, isLoading]);


    const deleteLineItem = useCallback(async (idToDelete) => {
        if (isSaving || isLoading) return;

        const itemToDelete = lineItems.find(item => item.id === idToDelete);
        if (!itemToDelete) return;

        // Soft-delete from the database if it's an existing item
        if (itemToDelete.detail_id) { // Use detail_id as the permanent identifier
            try {
                await axios.patch(`/api/v1/tables/reimb_details`, { status: 'Cancelled' }, {
                    headers: { Authorization: `Bearer ${token}` },
                    params: { detail_id: `eq.${itemToDelete.detail_id}` }
                });
                toast.warn('Line item cancelled in the database.');
            } catch (error) {
                console.error("Error soft-deleting line item:", error);
                toast.error("Failed to cancel line item. Please try again.");
                return;
            }
        }

        // Update UI state
        setLineItems(prev => prev.filter(item => item.id !== idToDelete));
        toast.warn('Line item deleted from view.');
    }, [isSaving, isLoading, token, lineItems]);

    const removeAttachedBill = async (billId, docId) => {
        if (!docId) {
            // Only a pending file in UI
            setRequestDetails(prev => ({
                ...prev,
                attachedBills: prev.attachedBills.filter(b => b.doc_id !== docId),
            }));
            return;
        }

        try {
            const config = { headers: { Authorization: `Bearer ${token}` } };

            // 1. Cancel doc
            await axios.patch(
                `/api/v1/tables/reimb_docs?doc_id=eq.${docId}`,
                { status: "cancel" },
                config
            );

            // 2. Cancel related details
            await axios.patch(
                `/api/v1/tables/reimb_details?doc_id=eq.${docId}`,
                { status: "cancel" },
                config
            );

            // 3. Update state locally only
            setRequestDetails(prev => ({
                ...prev,
                attachedBills: prev.attachedBills.filter(b => b.doc_id !== docId),
            }));

            setLineItems(prev =>
                prev.filter(item => item.doc_id !== docId)
            );

            // ❌ Do NOT call loadExistingRequest here
            toast.success("Bill removed successfully.");
        } catch (err) {
            console.error("Failed to remove bill:", err);
            toast.error("Failed to remove bill. Please try again.");
        }
    };


    /**
     * Generic save function to handle all data updates.
     * This is the core "auto-save" mechanism.
     */
    const handleSave = useCallback(async () => {
        setIsSaving(true);
        try {
            if (!user?.user_id || !token) {
                toast.error("Authentication information is missing.");
                setIsSaving(false);
                return;
            }

            let currentReqId = currentRequestId;
            if (!currentReqId) {
                // If this is the first save, create a new draft request
                currentReqId = await createNewDraftRequest();
                if (!currentReqId) {
                    setIsSaving(false);
                    return;
                }
            }

            // Filter new line items and bills to be saved
            const newBills = requestDetails.attachedBills.filter(b => b.isPending);
            const newItems = lineItems.filter(i => i.isNew);

            // Handle new bill uploads
            for (const bill of newBills) {
                await uploadAndSaveDocument(bill, currentReqId);
            }

            // Handle new manual line item saves
            for (const item of newItems) {
                await saveLineItem(item, currentReqId);
            }

            // Update the main request details (comments, approver) and amount
            const totalAmount = lineItems.reduce((sum, item) => sum + (parseFloat(item.amount) || 0), 0);
            await updateRequest(currentReqId, {
                // overallComments: requestDetails.overallComments,
                // approver: requestDetails.approver,
                requested_amt: totalAmount,
                updated_at: new Date().toISOString()
            });

            // toast.success('Draft saved successfully!');
        } catch (error) {
            console.error('Auto-save failed:', error);
            // toast.error('Failed to save draft automatically.');
        } finally {
            setIsSaving(false);
        }
    }, [user, token, currentRequestId, requestDetails.overallComments, requestDetails.approver, requestDetails.attachedBills, lineItems, uploadAndSaveDocument, saveLineItem, updateRequest]);

    // Auto-save effect
    // Auto-save effect
    useEffect(() => {
        const timeout = setTimeout(() => {
            const hasChanges =
                // requestDetails.overallComments ||
                // requestDetails.approver ||
                requestDetails.attachedBills.some(b => b.isPending) ||
                lineItems.some(i => i.isNew);

            if (hasChanges && !isSaving && !isLoading) {
                handleSave();
            }
        }, 1500);

        return () => clearTimeout(timeout);
    }, [requestDetails.overallComments, requestDetails.approver, requestDetails.attachedBills, lineItems, handleSave, isSaving, isLoading]);


    // =====================================
    // Submission Action (Finalize Request)
    // =====================================
    const handleSubmit = async (e) => {
        e.preventDefault();
        setIsLoading(true);

        if (!user || !token) {
            toast.error("Authentication information is missing. Please log in again.");
            setIsLoading(false);
            return;
        }

        if (!currentRequestId) {
            toast.warn("Please add a line item or attach a bill first.");
            setIsLoading(false);
            return;
        }

        // if (!requestDetails.approver) {
        //     toast.warn("Please select an approver before submitting.");
        //     setIsLoading(false);
        //     return;
        // }

        try {
            // Make sure all pending changes are saved first
            await handleSave();

            // Then, submit the request
            const payload = {
                status: 'Pending',
                stage: 'Approval',
                updated_at: new Date().toISOString(),
                // Add any other final fields like approver, comments etc.
                // approver: requestDetails.approver,
                // overallComments: requestDetails.overallComments,
            };

            const response = await axios.patch(`/api/v1/tables/reimb_requests`, payload, {
                headers: { Authorization: `Bearer ${token}` },
                params: { request_id: `eq.${currentRequestId}` }
            });

            if (response.status === 200) {
                toast.success('Reimbursement request submitted successfully!');
                // You would typically navigate the user away here
                // We'll navigate back to the request list for this demo
                navigate('/requests');
            } else {
                toast.error('Submission failed.');
            }
        } catch (error) {
            console.error('Error during submission:', error);
            toast.error('Error connecting to the server for submission.');
        } finally {
            setIsLoading(false);
        }
    };

    // =====================================
    // "Save as Draft" Action
    // =====================================
    const handleSaveAsDraft = async () => {
        await handleSave(); // Trigger the comprehensive save
    };

    // =====================================
    // Table column definitions
    // =====================================
    const lineItemColumns = [
        { key: 'sr_no', header: 'SR No', sortable: false, filterable: false, width: '50px', render: (item, index) => index + 1 },
        { key: 'billNo', header: 'Bill No', sortable: true, filterable: false, width: '100px', render: (item) => (<input type="text" className="table-input" value={item.billNo || ''} onChange={(e) => handleLineItemChange(item.id, 'billNo', e.target.value)} />) },
        { key: 'billType', header: 'Bill Type', sortable: true, filterable: false, width: '150px', render: (item) => (<select className="table-select" value={item.billType || ''} onChange={(e) => handleLineItemChange(item.id, 'billType', e.target.value)} > <option value="">Select Type</option> {BILL_TYPES.map(type => <option key={type} value={type}>{type}</option>)} </select>) },
        { key: 'vendor', header: 'Vendor', sortable: true, filterable: false, width: '150px', render: (item) => (<input type="text" className="table-input" value={item.vendor || ''} onChange={(e) => handleLineItemChange(item.id, 'vendor', e.target.value)} />) },
        { key: 'date', header: 'Date', sortable: true, width: '120px', filterable: false, render: (item) => (<input type="date" className="table-input" value={item.date ? item.date.split('T')[0] : ''} onChange={(e) => handleLineItemChange(item.id, 'date', e.target.value)} />) },
        { key: 'amount', header: 'Amount', sortable: true, filterable: false, width: '150px', render: (item) => (<input type="number" className="table-input" value={item.amount || ''} onChange={(e) => handleLineItemChange(item.id, 'amount', e.target.value)} step="0.01" />) },
        { key: 'requesterComments', header: 'Requester Comments', sortable: true, filterable: false, width: '200px', render: (item) => (<textarea className="table-input table-textarea" value={item.requesterComments || ''} onChange={(e) => handleLineItemChange(item.id, 'requesterComments', e.target.value)} />) },
        { key: 'actions', header: 'Actions', width: '50px', render: (item) => (<button type="button" onClick={(e) => { e.stopPropagation(); deleteLineItem(item.id); }} className="table-action-button text-red-500 hover:text-red-700" title="Delete Line Item" > <Trash2 className="w-4 h-4" /> </button>) }
    ];

    const openDocumentViewModal = (file) => {
        setSelectedFileForModal(file);
        setIsDocumentModalOpen(true);
    };

    const closeDocumentViewModal = () => {
        setIsDocumentModalOpen(false);
        setSelectedFileForModal(null);
    };

    // =====================================
    // JSX
    // =====================================

    if (isPageLoading) {
        return (
            <div className="flex justify-center items-center h-screen w-full">
                <Loader2 className="h-10 w-10 animate-spin text-gray-500" />
                <p className="ml-4 text-gray-600">Loading request details...</p>
            </div>
        );
    }

    return (
        <div className="reimbursement-form-container">
            <style>
                {`
                @import url('https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600;700&display=swap');

                :root {
                    --color-primary: #4f46e5;
                    --color-primary-hover: #4338ca;
                    --primary-light: #6366f1;
                    --primary-color: #4f46e5;
                    --primary-600: #4f46e5;
                    --success-500: #10b981;
                    --warning-500: #f59e0b;
                    --color-secondary: #e5e7eb;
                    --color-secondary-hover: #d1d5db;
                    --color-destructive: #ef4444;
                    --color-destructive-hover: #dc2626;
                    --color-text-primary: #111827;
                    --color-text-secondary: #6b7280;
                    --color-text-on-dark: #f0f2f5;
                    --surface-page-bg: #f4f6f9;
                    --surface-panel-bg: #ffffff;
                    --border-color: #e2e8f0;
                    --shadow-sm: 0 1px 3px 0 rgba(0, 0, 0, 0.1), 0 1px 2px -1px rgba(0, 0, 0, 0.1);
                    --shadow-md: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -2px rgba(0, 0, 0, 0.1);
                    --shadow-lg: 0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -4px rgba(0, 0, 0, 0.1);
                    --radius-lg: 0.75rem;
                    --radius-md: 0.5rem;
                    --font-family: 'Poppins', sans-serif;
                }

                * { box-sizing: border-box; }
                body { background-color: var(--surface-page-bg); font-family: var(--font-family); }
                .reimbursement-form-container::before {
                    content: ''; position: absolute; top: 0; left: 6px; right: 6px; height: 4px;
                    background: linear-gradient(90deg, var(--primary-600), var(--success-500), var(--warning-500));
                    border-radius: var(--radius-lg) var(--radius-lg) 0 0;
                }

                .reimbursement-form-container {
                    padding: 24px; font-family: var(--font-family); background: var(--surface-panel-bg);
                    border-radius: var(--radius-lg); box-shadow: var(--shadow-lg); border: 1px solid var(--border-color);
                    margin: 20px; max-width: 1500px; min-width: unset; position: relative;
                }
                .form-header-wrapper { display: flex; flex-direction: column; align-items: flex-start; justify-content: space-between; margin-bottom: 0px; }
                @media (min-width: 768px) { .form-header-wrapper { flex-direction: row; align-items: center; margin-bottom: 0px; } }
                .form-title-and-separator { flex-grow: 1; padding-right: 0; }
                @media (min-width: 768px) { .form-title-and-separator { padding-right: 20px; } }
                .section-title { font-size: 1.5rem; font-weight: 700; color: var(--color-text-primary); margin-bottom: 20px; }
                .section-separator { width: 100%; height: 2px; background: linear-gradient(to right, var(--primary-light), var(--primary-color), transparent); margin: -16px 0 2px 0; border-radius: 1px; }

                .file-upload-area-compact {
                    border: 1px dashed var(--border-color); border-radius: var(--radius-lg); padding: 1rem; text-align: center;
                    cursor: pointer; transition: all 0.2s ease; background: #fafafa; width: 100%; max-width: 350px;
                    display: flex; flex-direction: column; align-items: center; justify-content: center; margin-top: 20px;
                }
                @media (min-width: 768px) { .file-upload-area-compact { margin-top: 0; } }
                .file-upload-area-compact:hover, .file-upload-area-compact.drag-over { border-color: var(--color-primary); background: #eff2ff; }
                .upload-input { display: none; }
                .upload-label-compact { display: flex; flex-direction: column; align-items: center; cursor: pointer; }
                .upload-icon-compact { width: 30px; height: 30px; color: var(--color-primary); margin-bottom: 0.25rem; }
                .upload-text-group { font-weight: 600; color: var(--color-text-primary); line-height: 1.2; font-size: 0.9rem; }
                .upload-subtext { font-weight: 400; color: var(--color-text-secondary); font-size: 0.75rem; }

                .tab-nav { display: flex; border-bottom: 1px solid var(--border-color); margin-bottom: 10px; }
                .tab-button { background: transparent; border: none; padding: 10px 16px; cursor: pointer; font-size: 0.9rem; font-weight: 600; font-family: var(--font-family); color: var(--color-text-secondary); position: relative; transition: color 0.2s; white-space: nowrap; }
                .tab-button.active { color: var(--color-primary); }
                .tab-button::after { content: ''; position: absolute; bottom: -1px; left: 0; width: 100%; height: 2px; background: var(--color-primary); transform: scaleX(0); transition: transform 0.2s; }
                .tab-button.active::after { transform: scaleX(1); }

                .form-actions-bottom { display: flex; justify-content: flex-start; margin-top: 10px; }
                .form-grid-2-col { display: grid; grid-template-columns: 1fr; gap: 20px; margin-top: 20px; }
                @media (min-width: 768px) { .form-grid-2-col { grid-template-columns: 1fr 1fr; } }
                .form-group { display: flex; flex-direction: column; }
                .form-label { font-size: 0.85rem; font-weight: 600; color: var(--color-text-primary); margin-bottom: 6px; }
                .form-textarea, .form-select, .form-input {
                    width: 100%; padding: 8px; border: 1px solid var(--border-color); border-radius: var(--radius-md);
                    font-family: var(--font-family); font-size: 0.9rem; color: var(--color-text-primary);
                    background-color: var(--surface-panel-bg);
                }
                .form-textarea:focus, .form-select:focus, .form-input:focus { outline: none; border-color: var(--color-primary); box-shadow: 0 0 0 3px rgba(79, 70, 229, 0.1); }

                .form-submit-area { margin-top: 20px; display: flex; justify-content: flex-start; gap: 15px; }
                .btn-primary, .btn-secondary {
                    padding: 10px 20px; border-radius: var(--radius-md); font-weight: 600; cursor: pointer;
                    transition: all 0.2s ease; font-size: 0.9rem; font-family: var(--font-family); border: none;
                }
                .btn-primary { background: linear-gradient(135deg, var(--color-primary), var(--color-primary-hover)); color: white; box-shadow: var(--shadow-sm); }
                .btn-primary:hover { background: linear-gradient(135deg, var(--color-primary-hover), var(--color-primary)); }
                .btn-secondary { background-color: transparent; border: 1px solid var(--border-color); color: var(--color-text-primary); display: flex; align-items: center; gap: 8px; box-shadow: var(--shadow-sm); }
                .btn-secondary:hover { background-color: var(--color-secondary-hover); }

                .attachments-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 20px; padding-top: 15px; }
                @media (min-width: 600px) { .attachments-grid { grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); } }
                .bill-card { position: relative; border: 1px solid var(--border-color); border-radius: var(--radius-md); overflow: hidden; box-shadow: var(--shadow-sm); }
                .bill-preview-img { width: 100%; height: 150px; object-fit: cover; }
                .bill-info { padding: 10px; }
                .bill-name { font-weight: 500; font-size: 0.9rem; color: var(--color-text-primary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; margin-bottom: 4px; }
                .bill-overlay { position: absolute; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0, 0, 0, 0.6); display: flex; align-items: center; justify-content: center; gap: 10px; opacity: 0; transition: opacity 0.3s ease; }
                .bill-card:hover .bill-overlay { opacity: 1; }
                .bill-view-button { background: white; color: var(--color-primary); border-radius: 50%; width: 40px; height: 40px; display: flex; align-items: center; justify-content: center; box-shadow: var(--shadow-sm); transition: transform 0.2s ease; border: none; cursor: pointer; }
                .bill-view-button:hover { transform: scale(1.1); }
                .modal-overlay { position: fixed; top: 0; left: 0; right: 0; bottom: 0; background-color: rgba(0, 0, 0, 0.7); display: flex; align-items: center; justify-content: center; z-index: 1000; }
                .modal-content { background: var(--surface-panel-bg); padding: 24px; border-radius: var(--radius-lg); max-width: 90vw; max-height: 90vh; overflow: hidden; position: relative; }
                .modal-close-button { position: absolute; top: 10px; right: 10px; background: none; border: none; cursor: pointer; color: var(--color-text-secondary); transition: color 0.2s; }
                .modal-close-button:hover { color: var(--color-destructive); }
                .modal-title { font-size: 1.25rem; font-weight: 600; margin-bottom: 1rem; color: var(--color-text-primary); }
                .modal-body { width: 100%; height: 100%; }
                .table-container { margin-bottom: 20px; }
                .reimb-table { width: 100%; border-collapse: collapse; }
                .reimb-table th, .reimb-table td { padding: 12px; border: 1px solid var(--border-color); text-align: left; vertical-align: top; }
                .reimb-table th { background-color: #f8fafc; font-size: 0.8rem; font-weight: 600; color: var(--color-text-primary); text-transform: uppercase; }
                .reimb-table td { font-size: 0.9rem; color: var(--color-text-secondary); }
                .table-input, .table-select { width: 100%; font-family: var(--font-family); padding: 6px 10px; border: 1px solid var(--border-color); border-radius: var(--radius-md); font-size: 0.8rem; }
                .table-textarea { width: 100%; min-height: 24px; height: 30px; max-height: 100px; resize: vertical; font-size: 0.8rem; }
                .table-action-button { background: none; border: none; cursor: pointer; display: flex; align-items: center; justify-content: center; }
                .text-red-500 { color: #ef4444; }
                .hover\\:text-red-700:hover { color: #b91c1c; }
                .loading-spinner {
                    display: flex; justify-content: center; align-items: center; height: 100vh; font-size: 1.5rem;
                }
                .btn-submit { background-color: var(--color-primary); color: white; }
                .btn-draft { background-color: var(--color-secondary); color: var(--color-text-primary); }
                .btn-submit:disabled, .btn-draft:disabled { opacity: 0.5; cursor: not-allowed; }
                .empty-state-table {
                    text-align: center;
                    color: var(--color-text-secondary);
                    padding: 2rem;
                    border: 1px dashed var(--border-color);
                    border-radius: var(--radius-md);
                    margin-top: 1rem;
                }
                `}
            </style>

            <div className="form-header-wrapper">
                <div className="form-title-and-separator">
                    <h2 className="section-title">New Reimbursement Request {currentRequestId ? `(Request ID: ${currentRequestId})` : ''}</h2>
                    <div className="section-separator"></div>
                </div>

                <div
                    className={`file-upload-area-compact ${isDraggingOver ? 'drag-over' : ''}`}
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                >
                    <input
                        type="file"
                        multiple
                        onChange={handleBillUpload}
                        className="upload-input"
                        id="billUploadCompact"
                        accept=".pdf,.jpg,.jpeg,.png"
                        ref={fileInputRef}
                        disabled={isLoading || isSaving}
                    />
                    <label htmlFor="billUploadCompact" className="upload-label-compact">
                        <UploadCloud className="upload-icon-compact" />
                        <div className="upload-text-group">
                            <span>Upload Bills</span><br />
                            <span className="upload-subtext">Drag & Drop or Click</span>
                        </div>
                    </label>
                </div>
            </div>

            <div className="tab-nav">
                <button
                    onClick={() => setActiveTab('details')}
                    className={`tab-button ${activeTab === 'details' ? 'active' : ''}`}
                >
                    Request Details
                </button>
                <button
                    onClick={() => setActiveTab('attachments')}
                    className={`tab-button ${activeTab === 'attachments' ? 'active' : ''}`}
                >
                    Attached Bills ({requestDetails.attachedBills.length})
                </button>
            </div>

            {activeTab === 'details' && (
                <form onSubmit={handleSubmit}>
                    <TableComponent
                        data={lineItems}
                        columns={lineItemColumns}
                        sortField={null}
                        setSortField={() => { }}
                        sortAsc={true}
                        setSortAsc={() => { }}
                        page={1}
                        setPage={() => { }}
                        columnFilters={{}}
                        setColumnFilters={() => { }}
                        emptyMessage="No line items added yet."
                        pageSize={10}
                    />

                    <div className="form-actions-bottom">
                        <button
                            type="button"
                            onClick={addLineItem}
                            className="btn-secondary"
                            disabled={isLoading || isSaving}
                        >
                            <PlusCircle /> Add Line Item
                        </button>
                    </div>

                    <div className="form-grid-2-col">
                        <div className="form-group">
                            <label htmlFor="overallComments" className="form-label">Overall Requester Comments</label>
                            <textarea
                                id="overallComments"
                                className="form-textarea"
                                rows="1"
                                value={requestDetails.overallComments}
                                onChange={(e) => setRequestDetails(prev => ({ ...prev, overallComments: e.target.value }))}
                                placeholder="Any general comments for this request..."
                                disabled={isLoading || isSaving}
                            ></textarea>
                        </div>

                    </div>

                    <div className="form-submit-area">
                        <button
                            type="submit"
                            className="btn-primary btn-submit"
                            disabled={isLoading || isSaving || lineItems.length === 0}
                        >
                            {isLoading ? 'Submitting...' : 'Submit for Approval'}
                        </button>
                        <button
                            type="button"
                            onClick={handleSaveAsDraft}
                            className="btn-secondary btn-draft"
                            disabled={isLoading || isSaving}
                        >
                            {isSaving ? 'Saving...' : <><Save /> Save as Draft</>}
                        </button>
                    </div>
                </form>
            )}



            {activeTab === 'attachments' && (
                <div className="attachments-tab-content">
                    <div className="attachments-grid">
                        {requestDetails.attachedBills.length === 0 ? (
                            <p className="text-gray-600 text-center col-span-full py-10">
                                No bills attached yet. Please upload them using the button above.
                            </p>
                        ) : (
                            requestDetails.attachedBills.map((bill, index) => (
                                <BillCard
                                    key={bill.id || index}
                                    bill={bill}
                                    user={user}
                                    token={token}
                                    openDocumentViewModal={openDocumentViewModal}
                                    removeAttachedBill={removeAttachedBill}
                                />
                            ))
                        )}

                    </div>
                </div>
            )}


            <ViewDocumentModal
                isOpen={isDocumentModalOpen}
                onRequestClose={closeDocumentViewModal}
                fileUrl={selectedFileForModal?.isPending && selectedFileForModal?.file ? URL.createObjectURL(selectedFileForModal.file) : selectedFileForModal?.url}
                fileName={selectedFileForModal?.name}
            />

            <ToastContainer position="top-right" autoClose={3000} hideProgressBar={false} newestOnTop={false} closeOnClick rtl={false} pauseOnFocusLoss draggable pauseOnHover />
        </div>
    );
};

export default NewRequest;
