import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Trash2, Pencil, GripVertical, Mail, CheckCircle, Send, Plus, Save, Settings, AlertTriangle } from 'lucide-react';
import { DndContext, closestCenter, useSensor, useSensors, PointerSensor } from '@dnd-kit/core';
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import axios from 'axios';
import { toast, ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { useSelector, useDispatch } from 'react-redux'; // Import useSelector and useDispatch
import "../styles/InvoiceConfig.css"
import { canUserEdit, canUserDelete } from '../../permissions'; // Import permission helpers
import { setAuth } from '../../store/authSlice'; // Import the setAuth action

const fieldTypes = ['text', 'number', 'date', 'array', 'boolean'];
const reconcileOptions = ['None', 'PO', 'GRN', 'PO,GRN'];

// Helper function for deep comparison of two objects
const areObjectsDeepEqual = (obj1, obj2) => {
  if (obj1 === obj2) return true; // Same object or primitive value

  if (typeof obj1 !== 'object' || obj1 === null ||
    typeof obj2 !== 'object' || obj2 === null) {
    return false; // Not both objects, or one is null
  }

  const keys1 = Object.keys(obj1);
  const keys2 = Object.keys(obj2);

  if (keys1.length !== keys2.length) return false; // Different number of keys

  for (const key of keys1) {
    // Check if key exists in obj2 and if values are deeply equal
    if (!keys2.includes(key)) return false;

    // Special handling for use_LLM: convert to boolean for comparison
    let val1 = obj1[key];
    let val2 = obj2[key];

    if (key === 'use_LLM') {
      val1 = String(val1).toLowerCase() === 'true'; // Convert 'true'/'false' strings to boolean
      val2 = String(val2).toLowerCase() === 'true'; // Convert 'true'/'false' strings to boolean
    }

    if (!areObjectsDeepEqual(val1, val2)) {
      return false;
    }
  }

  return true;
};

// Component for Auto-Approve Configuration tab
const AutoApproveConfig = () => {
  const [config, setConfig] = useState({
    extractionAndApprove: true,
    reconciliationAndSend: false,
  });
  const user = useSelector(state => state.auth.user); // Get user from Redux
  const userRole = user?.role;
  const canEditInvoiceConfig = canUserEdit(userRole, 'invoice_field_config');
  const permissionDeniedMessage = "You do not have permission to edit Invoice Field Configuration.";

  if (!user) return null; // Wait for user data to be loaded from Redux

  // Handles toggling the state of a configuration step
  const handleToggle = (step) => {
    if (!canEditInvoiceConfig) {
      toast.error(permissionDeniedMessage);
      return;
    }
    setConfig((prev) => ({ ...prev, [step]: !prev[step] }));
  };

  // Handles saving the auto-approve configuration
  const handleSave = () => {
    if (!canEditInvoiceConfig) {
      toast.error(permissionDeniedMessage);
      return;
    }
    console.log('Saving Auto-Approve Config:', config);
    toast.success('Auto-Approve configuration saved!');
  };

  return (
    <div className="config-section">
      <h3 className="config-title">Auto-Approval Process Steps</h3>
      <p className="config-description">
        Enable or disable steps in the automated invoice approval workflow.
      </p>
      <div className="stepper">
        <div className="step">
          <div className="step-icon-wrapper">
            <CheckCircle className="step-icon" size={24} />
          </div>
          <div className="step-content">
            <h4 className="step-title">Extraction & Approve</h4>
            <p className="step-description">
              Automatically approve data extracted from invoices.
            </p>
          </div>
          <label className="switch" title={!canEditInvoiceConfig ? permissionDeniedMessage : ""}>
            <input
              type="checkbox"
              checked={config.extractionAndApprove}
              onChange={() => handleToggle('extractionAndApprove')}
              disabled={!canEditInvoiceConfig} // Disable if no edit permission
            />
            <span className="slider round"></span>
          </label>
        </div>
        <div className="step-connector"></div>
        <div className="step">
          <div className="step-icon-wrapper">
            <Send className="step-icon" size={24} />
          </div>
          <div className="step-content">
            <h4 className="step-title">Reconciliation & Send to ERP</h4>
            <p className="step-description">
              Reconcile and send the approved data to your ERP system.
            </p>
          </div>
          <label className="switch" title={!canEditInvoiceConfig ? permissionDeniedMessage : ""}>
            <input
              type="checkbox"
              checked={config.reconciliationAndSend}
              onChange={() => handleToggle('reconciliationAndSend')}
              disabled={!canEditInvoiceConfig} // Disable if no edit permission
            />
            <span className="slider round"></span>
          </label>
        </div>
      </div>
      <div className="footer-actions">
        <button
          className="action-button primary-action"
          onClick={handleSave}
          disabled={!canEditInvoiceConfig} // Disable if no edit permission
          title={!canEditInvoiceConfig ? permissionDeniedMessage : "Save Auto-Approve Configuration"}
        >
          <Save size={16} /> Save Configuration
        </button>
      </div>
    </div>
  );
};

// Component for Email Configuration tab
const EmailConfig = () => {
  const [emails, setEmails] = useState({ to: '', cc: '' });
  const user = useSelector(state => state.auth.user); // Get user from Redux
  const userRole = user?.role;
  const canEditInvoiceConfig = canUserEdit(userRole, 'invoice_field_config');
  const permissionDeniedMessage = "You do not have permission to edit Invoice Field Configuration.";

  if (!user) return null; // Wait for user data to be loaded from Redux

  // Handles changes in email input fields
  const handleChange = (e) => {
    if (!canEditInvoiceConfig) {
      toast.error(permissionDeniedMessage);
      return;
    }
    const { name, value } = e.target;
    setEmails((prev) => ({ ...prev, [name]: value }));
  };

  // Handles saving the email configuration
  const handleSave = () => {
    if (!canEditInvoiceConfig) {
      toast.error(permissionDeniedMessage);
      return;
    }
    console.log('Saving Email Config:', emails);
    toast.success('Email settings saved!');
  };

  return (
    <div className="config-section">
      <h3 className="config-title">Notification Email Settings</h3>
      <p className="config-description">
        Set the recipients for email alerts when processing errors occur.
      </p>
      <div className="email-form">
        <div className="form-group">
          <label htmlFor="to-emails">To:</label>
          <div className="input-with-icon">
            <Mail size={18} />
            <input
              type="text"
              id="to-emails"
              name="to"
              value={emails.to}
              onChange={handleChange}
              placeholder="admin@example.com, support@example.com"
              disabled={!canEditInvoiceConfig} // Disable if no edit permission
              title={!canEditInvoiceConfig ? permissionDeniedMessage : "Enter 'To' email addresses"}
            />
          </div>
          <small>
            Use comma-separated values for multiple email addresses.
          </small>
        </div>
        <div className="form-group">
          <label htmlFor="cc-emails">CC:</label>
          <div className="input-with-icon">
            <Mail size={18} />
            <input
              type="text"
              id="cc-emails"
              name="cc"
              value={emails.cc}
              onChange={handleChange}
              placeholder="manager@example.com"
              disabled={!canEditInvoiceConfig} // Disable if no edit permission
              title={!canEditInvoiceConfig ? permissionDeniedMessage : "Enter 'CC' email addresses"}
            />
          </div>
          <small>
            Use comma-separated values for multiple email addresses.
          </small>
        </div>
      </div>
      <div className="footer-actions">
        <button
          className="action-button primary-action"
          onClick={handleSave}
          disabled={!canEditInvoiceConfig} // Disable if no edit permission
          title={!canEditInvoiceConfig ? permissionDeniedMessage : "Save Email Settings"}
        >
          <Save size={16} /> Save Configuration
        </button>
      </div>
    </div>
  );
};

// Main Invoice Structure Definition Component
const InvoiceStrucDef = ({ triggerRefreshUP, triggerSidebarRefresh }) => {
  const [fields, setFields] = useState([]); // State for fields displayed and edited in the table
  const [showSaveDialog, setShowSaveDialog] = useState(false); // State to control save confirmation dialog
  const [showDeleteDialog, setShowDeleteDialog] = useState(false); // State to control delete confirmation dialog
  const [fieldToDeleteIndex, setFieldToDeleteIndex] = useState(null); // State to store index of field to delete
  const [canSave, setCanSave] = useState(false); // State to enable/disable save button
  const [tableConfigGenerated, setTableConfigGenerated] = useState(false); // State to track if config is saved
  const [activeTab, setActiveTab] = useState('extraction'); // State for active tab
  const [loading, setLoading] = useState(true);

  const dispatch = useDispatch(); // Get the dispatch function
  const user = useSelector(state => state.auth.user); // Get user from Redux
  const tenantId = user?.tenantId;
  const userRole = user?.role;
  const token = user?.token;
  // Permissions for Invoice Field Config
  const canEditInvoiceConfig = canUserEdit(userRole, 'invoice_field_config');
  const canDeleteInvoiceConfig = canUserDelete(userRole, 'invoice_field_config');

  const editPermissionDeniedMessage = "You do not have permission to edit Invoice Field Configuration.";
  const deletePermissionDeniedMessage = "You do not have permission to delete Invoice Field Configuration.";

  // State to store original fields in backend-compatible format for comparison
  const [originalFields, setOriginalFields] = useState([]);

  // Use a ref to prevent duplicate toasts on initial load
  const isToastShown = useRef(false);

  const fetchTenantNames = useCallback(async (tenantIds) => {
    if (!tenantIds.length || !token) {
        return {};
    }

    try {
        const tenantPromises = tenantIds.map(id =>
            axios.get(`/api/v1/tables/ap_tenants?tenant_id=eq.${id}`, {
                headers: { Authorization: `Bearer ${token}` }
            })
        );
        const tenantResponses = await Promise.all(tenantPromises);
        const tenantNameMap = {};
        tenantResponses.forEach(res => {
            const tenant = res.data[0];
            if (tenant) {
                tenantNameMap[tenant.tenant_id] = tenant.tenant_name;
            }
        });
        return tenantNameMap;
    } catch (error) {
        console.error("Failed to fetch tenant names:", error);
        toast.error("Failed to load some tenant names.");
        return {};
    }
  }, [token]);

  // useEffect to fetch invoice field configuration on component mount or tenantId change
  useEffect(() => {
    let isMounted = true; // Flag to prevent state updates on unmounted component
    if (!user || !token) {
      console.log('User or Token not found, skipping config fetch.');
      setLoading(false);
      return;
    }

    // Super admin does not have a tenant ID and should be able to view all configurations
    const isSuperAdmin = userRole === 'super_admin';
    const fetchUrl = isSuperAdmin ? '/api/v1/tables/ap_field_config' : `/api/v1/tables/ap_field_config?tenant_id=eq.${tenantId}`;
    
    console.log(`Fetching config for ${isSuperAdmin ? 'all tenants' : 'tenant ID:' + tenantId}`);
    setLoading(true);
    
    axios
      .get(fetchUrl, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      })
      .then(async (res) => {
        if (!isMounted) return; // Prevent state update if component unmounted

        if (res.data && res.data.length > 0) {
          let enrichedData = res.data;
          if (isSuperAdmin) {
            const uniqueTenantIds = [...new Set(res.data.map(f => f.tenant_id))].filter(Boolean);
            const tenantNameMap = await fetchTenantNames(uniqueTenantIds);
            enrichedData = res.data.map(f => ({
              ...f,
              tenant_name: f.tenant_id ? tenantNameMap[f.tenant_id] || 'N/A' : 'N/A'
            }));
          }

          const convertedForFrontend = enrichedData.map((f) => ({
            config_id: f.config_id,
            name: f.field_name,
            type: f.field_type,
            parent: f.parent || '',
            desc: f.description || '',
            reconcile: f.reconcile || 'None',
            use_LLM: String(f.use_LLM),
            tenant_name: f.tenant_name || 'N/A'
          }));
          setFields(convertedForFrontend);

          const originalBackendFormat = enrichedData.map((f) => ({
            config_id: f.config_id,
            tenant_id: f.tenant_id,
            field_name: f.field_name,
            field_type: f.field_type,
            parent: f.parent || '',
            description: f.description || '',
            reconcile: f.reconcile || 'None',
            use_LLM: String(f.use_LLM),
            tenant_name: f.tenant_name || 'N/A'
          }));
          setOriginalFields(originalBackendFormat);
          setTableConfigGenerated(true);
          setCanSave(false);
          if (!isToastShown.current) {
            toast.success('Invoice configuration loaded successfully!');
            isToastShown.current = true;
          }
        } else {
          console.log('No tenant-specific config found. Fetching generic fields.');
          toast.warn('No tenant-specific configuration found. Loading generic fields.');
          fetchGenericFields(isMounted);
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        console.warn('⚠️ Error fetching tenant-specific config, falling back to generic fields:', err);
        toast.error('Failed to load tenant-specific configuration. Loading generic fields.');
        fetchGenericFields(isMounted);
      })
      .finally(() => {
        if(isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [tenantId, user, userRole, token, fetchTenantNames]); // Re-run this effect when tenantId, user, or token changes

  // Function to fetch generic invoice fields if no tenant-specific config exists
  const fetchGenericFields = (isMounted) => {
    if (!token) {
      console.log('Token not found, cannot fetch generic fields.');
      return;
    }
    fetch('/api/v1/tables/ap_generic_fields',
      {
        headers: {
          Authorization: `Bearer ${token}`
        }
      }
    )
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        if (!isMounted) return;
        console.log('Generic fields loaded:', data);
        const mappedForFrontend = data.map((f) => ({
          config_id: null,
          name: f.field,
          type: f.type,
          parent: f.parent || '',
          desc: f.description || '',
          reconcile: f.reconcile || 'None',
          use_LLM: String(f.use_llm),
        }));
        setFields(mappedForFrontend);

        const originalBackendFormat = data.map((f) => ({
          config_id: null,
          tenant_id: tenantId,
          field_name: f.field,
          field_type: f.type,
          parent: f.parent || '',
          description: f.description || '',
          reconcile: f.reconcile || 'None',
          use_LLM: String(f.use_llm),
        }));
        setOriginalFields(originalBackendFormat);
        setCanSave(true);
        setTableConfigGenerated(false);
        if (!isToastShown.current) {
          toast.success('Generic fields loaded successfully!');
          isToastShown.current = true;
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        console.error('❌ Failed to load generic fields:', err);
        toast.error('Failed to load generic fields.');
      })
      .finally(() => {
        if(isMounted) setLoading(false);
      });
  };

  // Handles adding a new empty field row to the table
  const handleAddField = () => {
    // Both super_admin and tenant users can edit, so check canEditInvoiceConfig
    if (!canEditInvoiceConfig) {
      toast.error(editPermissionDeniedMessage);
      return;
    }
    setFields([
      ...fields,
      {
        config_id: null,
        name: '',
        type: 'text',
        parent: '',
        desc: '',
        reconcile: 'None',
        use_LLM: '',
        tenant_name: userRole === 'super_admin' ? 'N/A' : null
      },
    ]);
    setCanSave(true);
    setTableConfigGenerated(false);
    toast.info('New field added. Remember to save the structure!');
  };

  // DND-Kit sensors for drag and drop functionality
  const sensors = useSensors(useSensor(PointerSensor));

  // Handles the end of a drag operation to reorder fields
  const handleDragEnd = (event) => {
    // Both super_admin and tenant users can reorder, so check canEditInvoiceConfig
    if (!canEditInvoiceConfig) {
      toast.error(editPermissionDeniedMessage);
      return;
    }
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    // Correctly find the index of the active and over items based on their unique IDs
    const oldIndex = fields.findIndex(f => (f.config_id || `new-${fields.indexOf(f)}`) === active.id);
    const newIndex = fields.findIndex(f => (f.config_id || `new-${fields.indexOf(f)}`) === over.id);

    if (oldIndex === -1 || newIndex === -1) {
      console.error("Drag and drop failed: one of the items could not be found.");
      return;
    }
    
    const reorderedFields = arrayMove(fields, oldIndex, newIndex);

    setFields(reorderedFields);
    setCanSave(true);
    toast.info('Field reordered. Remember to save the structure!');
  };

  // SortableRow component for DND-Kit
  function SortableRow({ index, field, children }) {
    // Use a truly unique key for each field, combining config_id (if it exists) with the index
    const uniqueId = field.config_id || `new-${index}`;
    const {
      attributes,
      listeners,
      setNodeRef,
      transform,
      transition,
      isDragging,
    } = useSortable({ id: uniqueId });
    const style = {
      transform: CSS.Transform.toString(transform),
      transition,
      zIndex: isDragging ? 100 : 'auto',
      boxShadow: isDragging ? '0 10px 20px rgba(0,0,0,0.15)' : undefined,
      backgroundColor: isDragging ? 'rgba(255, 255, 255, 0.95)' : 'inherit',
    };

    return (
      <tr ref={setNodeRef} style={style} {...attributes}>
        {children(listeners, field, index)}
      </tr>
    );
  }

  // Handles initiating the removal of a field row, showing confirmation dialog
  const handleRemoveField = (index) => {
    // Only super_admin users can delete fields, so check canDeleteInvoiceConfig
    if (!canDeleteInvoiceConfig) {
      toast.error(deletePermissionDeniedMessage);
      return;
    }
    setFieldToDeleteIndex(index);
    setShowDeleteDialog(true);
  };

  // Confirms and executes the deletion of a field
  const confirmDeleteField = () => {
    if (fieldToDeleteIndex !== null) {
      const updatedFields = fields.filter((_, i) => i !== fieldToDeleteIndex);
      setFields(updatedFields);
      setCanSave(true);
      setTableConfigGenerated(false);
      toast.info('Field marked for removal. Remember to save the structure to apply changes!');
    }
    setShowDeleteDialog(false);
    setFieldToDeleteIndex(null);
  };

  // Cancels the deletion of a field
  const cancelDeleteField = () => {
    setShowDeleteDialog(false);
    setFieldToDeleteIndex(null);
  };

  // Handles changes to individual field properties (name, type, desc, etc.)
  const handleFieldChange = (index, key, value) => {
    // Both super_admin and tenant users can edit, so check canEditInvoiceConfig
    if (!canEditInvoiceConfig) {
      toast.error(editPermissionDeniedMessage);
      return;
    }
    const updated = [...fields];
    updated[index][key] = value;
    setFields(updated);
    setCanSave(true);
    setTableConfigGenerated(false);
  };

  // Initiates the save schema process, performing validation first
  const handleSaveSchema = () => {
    // Both super_admin and tenant users can save/update, so check canEditInvoiceConfig
    if (!canEditInvoiceConfig) {
      toast.error(editPermissionDeniedMessage);
      return;
    }
    const hasEmptyName = fields.some((field) => field.name.trim() === '');
    if (hasEmptyName) {
      toast.error('Error: Field names cannot be empty.');
      return;
    }
    setShowSaveDialog(true);
  };

  // Cancels the save operation
  const cancelGenerate = () => setShowSaveDialog(false);

  // Confirms and executes the save operation (updates, additions, and deletions)
  const confirmGenerate = async () => {
    if (!canEditInvoiceConfig) {
      toast.error(editPermissionDeniedMessage);
      setShowSaveDialog(false);
      return;
    }

    if (!token) {
      toast.error('Authentication information not found. Please log in.');
      setShowSaveDialog(false);
      return;
    }
    
    // Determine the target tenant ID for the save operation
    const isSuperAdmin = userRole === 'super_admin';
    const targetTenantId = isSuperAdmin ? fields[0]?.tenant_id : tenantId;
    
    if (!targetTenantId && !isSuperAdmin) {
      toast.error('Cannot save configuration without a target tenant ID.');
      setShowSaveDialog(false);
      return;
    }

    const operations = [];
    const headers = { Authorization: `Bearer ${token}` };

    // 1. Find and queue deletion operations
    const fieldsToDelete = originalFields.filter(originalField => 
        !fields.some(currentField => currentField.config_id === originalField.config_id)
    );
    fieldsToDelete.forEach(field => {
        // Super admin can delete fields regardless of tenant, other roles can only delete their own
        if (isSuperAdmin || (field.tenant_id === targetTenantId)) {
            operations.push(axios.delete(`/api/v1/tables/ap_field_config?config_id=eq.${field.config_id}`, { headers }));
        }
    });

    // 2. Find and queue update and addition operations
    fields.forEach(field => {
        // Prepare the common payload for both POST and PATCH, excluding front-end only fields
        const payload = {
            field_name: field.name.trim(),
            field_type: field.type,
            parent: field.parent,
            description: field.desc.trim(),
            reconcile: field.reconcile,
            use_LLM: String(field.use_LLM).toLowerCase() === 'true',
        };

        if (field.config_id) {
            // Existing field: check if it needs to be updated
            const originalField = originalFields.find(o => o.config_id === field.config_id);
            const isChanged = originalField && (
                originalField.field_name !== payload.field_name ||
                originalField.field_type !== payload.field_type ||
                originalField.parent !== payload.parent ||
                originalField.description !== payload.description ||
                originalField.reconcile !== payload.reconcile ||
                String(originalField.use_LLM).toLowerCase() !== String(payload.use_LLM).toLowerCase()
            );

            // Only queue a PATCH for a field if it has changed AND the user has permission
            if (isChanged && (isSuperAdmin || (originalField.tenant_id === tenantId))) {
                // For PATCH, we do not include the tenant_id in the payload
                const patchUrl = `/api/v1/tables/ap_field_config?config_id=eq.${field.config_id}`;
                operations.push(axios.patch(patchUrl, payload, { headers }));
            }
        } else {
            // New field: queue a POST request.
            if (isSuperAdmin || tenantId) {
                // Add tenant_id to the payload for new records, but use null for super_admin
                const postPayload = { ...payload, tenant_id: isSuperAdmin ? null : tenantId };
                operations.push(axios.post('/api/v1/tables/ap_field_config', [postPayload], { headers }));
            }
        }
    });

    try {
      await Promise.all(operations);
      toast.success('Configuration saved successfully!');
      setTableConfigGenerated(true);
      setCanSave(false);
      // Dispatch action to update Redux state with the new configuration status
      // This will cause the sidebar to re-render and show the menus
      const updatedUser = { ...user, TableConfigExists: true };
      dispatch(setAuth({ user: updatedUser, token }));
      
    } catch (err) {
      console.error('❌ Failed to save config:', err);
      toast.error(err.response?.data?.error || err.response?.data?.message || 'Save failed. Check console for details.');
    } finally {
      setShowSaveDialog(false);
    }
  };

  const fetchInvoiceConfig = useCallback(async () => {
    let isMounted = true;
    if (!user || !token) {
        setLoading(false);
        return;
    }
    const isSuperAdmin = userRole === 'super_admin';
    const fetchUrl = isSuperAdmin ? '/api/v1/tables/ap_field_config' : `/api/v1/tables/ap_field_config?tenant_id=eq.${tenantId}`;
    setLoading(true);

    try {
        const res = await axios.get(fetchUrl, { headers: { Authorization: `Bearer ${token}` } });
        if (!isMounted) return;

        let enrichedData = res.data;
        if (isSuperAdmin) {
            const uniqueTenantIds = [...new Set(res.data.map(f => f.tenant_id))].filter(Boolean);
            const tenantNameMap = await fetchTenantNames(uniqueTenantIds);
            enrichedData = res.data.map(f => ({
                ...f,
                tenant_name: f.tenant_id ? tenantNameMap[f.tenant_id] || 'N/A' : 'N/A'
            }));
        }

        const convertedForFrontend = enrichedData.map((f) => ({
            config_id: f.config_id,
            name: f.field_name,
            type: f.field_type,
            parent: f.parent || '',
            desc: f.description || '',
            reconcile: f.reconcile || 'None',
            use_LLM: String(f.use_LLM),
            tenant_name: f.tenant_name || 'N/A'
        }));
        setFields(convertedForFrontend);

        const originalBackendFormat = enrichedData.map((f) => ({
            config_id: f.config_id,
            tenant_id: f.tenant_id,
            field_name: f.field_name,
            field_type: f.field_type,
            parent: f.parent || '',
            description: f.description || '',
            reconcile: f.reconcile || 'None',
            use_LLM: String(f.use_LLM),
            tenant_name: f.tenant_name || 'N/A'
        }));
        setOriginalFields(originalBackendFormat);
        setTableConfigGenerated(true);
        setCanSave(false);
        if (!isToastShown.current) {
          toast.success('Invoice configuration loaded successfully!');
          isToastShown.current = true;
        }
    } catch (err) {
        if (!isMounted) return;
        console.warn('⚠️ Error fetching config:', err);
        toast.error('Failed to load configuration.');
        setFields([]);
        setOriginalFields([]);
        setTableConfigGenerated(false);
    } finally {
        if (isMounted) setLoading(false);
    }
}, [user, userRole, tenantId, token, fetchTenantNames]);

useEffect(() => {
    fetchInvoiceConfig();
}, [fetchInvoiceConfig]);

  // Handles clicking the "Edit table" button to allow modifications
  const handleEditTable = () => {
    // Both super_admin and tenant users can edit, so check canEditInvoiceConfig
    if (!canEditInvoiceConfig) {
      toast.error(editPermissionDeniedMessage);
      return;
    }
    setTableConfigGenerated(false);
    setCanSave(true);
  };

  if (!user || loading) {
    return (
      <div className="invoice-config-loading-message">
        <AlertTriangle size={24} className="animate-spin text-gray-500" />
        Loading configuration...
      </div>
    );
  }

  return (
    <div className="invoice-struct-def">
      <ToastContainer position="top-right" autoClose={3000} hideProgressBar={false} newestOnTop={false} closeOnClick rtl={false} pauseOnFocusLoss draggable pauseOnHover />
      {/* <div className="tabs-container">
        <button
          className={`tab-button ${activeTab === 'extraction' ? 'active' : ''}`}
          onClick={() => setActiveTab('extraction')}
        >
          <Settings size={16} /> Extraction Config
        </button>
        <button
          className={`tab-button ${activeTab === 'autoApprove' ? 'active' : ''}`}
          onClick={() => setActiveTab('autoApprove')}
        >
          <CheckCircle size={16} /> Auto Approve Config
        </button>
        <button
          className={`tab-button ${activeTab === 'email' ? 'active' : ''}`}
          onClick={() => setActiveTab('email')}
        >
          <Mail size={16} /> Email Config
        </button>
      </div> */}

      <div className="tab-content">
        {activeTab === 'extraction' && (
          <>
            <h2 className="section-heading">
              Extraction Table Field Configuration
            </h2>
            {!tableConfigGenerated ? (
              // Editable table view
              <div className="field-table-wrapper">
                <DndContext
                  sensors={sensors}
                  collisionDetection={closestCenter}
                  onDragEnd={handleDragEnd}
                >
                  <table className="field-table">
                    <thead>
                      <tr>
                        <th style={{ width: '5%' }}>Sr.</th>
                        {userRole === 'super_admin' && <th style={{ width: '15%' }}>Tenant Name</th>}
                        <th style={{ width: '20%' }}>Field Name</th>
                        <th style={{ width: '10%' }}>Type</th>
                        <th style={{ width: '12%' }}>Parent</th>
                        <th style={{ width: '28%' }}>Description</th>
                        <th style={{ width: '10%' }}>Reconcile</th>
                        <th style={{ width: '5%' }}>Use LLM</th>
                        <th style={{ width: '5%' }}>Del</th>
                        <th style={{ width: '5%' }}>Drag</th>
                      </tr>
                    </thead>
                    <SortableContext
                      items={fields.map((field, idx) => field.config_id || `new-${idx}`)}
                      strategy={verticalListSortingStrategy}
                    >
                      <tbody>
                        {fields.map((field, idx) => (
                          <SortableRow
                            key={field.config_id || `new-${idx}`}
                            index={idx}
                            field={field}
                          >
                            {(listeners, rowField, rowIdx) => (
                              <>
                                <td
                                  style={{
                                    textAlign: 'center',
                                    color: '#6c757d',
                                  }}
                                >
                                  {rowIdx + 1}
                                </td>
                                {userRole === 'super_admin' && (
                                  <td>
                                    <input
                                      type="text"
                                      value={rowField.tenant_name || 'N/A'}
                                      disabled
                                      className="readonly-input"
                                    />
                                  </td>
                                )}
                                <td>
                                  <input
                                    type="text"
                                    className="editable-input"
                                    defaultValue={rowField.name}
                                    onBlur={(e) =>
                                      handleFieldChange(
                                        rowIdx,
                                        'name',
                                        e.target.value
                                      )
                                    }
                                    disabled={!canEditInvoiceConfig}
                                    title={!canEditInvoiceConfig ? editPermissionDeniedMessage : "Edit field name"}
                                  />
                                </td>
                                <td>
                                  <select
                                    className="editable-input"
                                    defaultValue={rowField.type}
                                    onBlur={(e) =>
                                      handleFieldChange(
                                        rowIdx,
                                        'type',
                                        e.target.value
                                      )
                                    }
                                    disabled={!canEditInvoiceConfig}
                                    title={!canEditInvoiceConfig ? editPermissionDeniedMessage : "Select field type"}
                                  >
                                    {fieldTypes.map((type) => (
                                      <option key={type}>{type}</option>
                                    ))}
                                  </select>
                                </td>
                                <td>
                                  <select
                                    className="editable-input"
                                    defaultValue={rowField.parent}
                                    onBlur={(e) =>
                                      handleFieldChange(
                                        rowIdx,
                                        'parent',
                                        e.target.value
                                      )
                                    }
                                    disabled={!canEditInvoiceConfig}
                                    title={!canEditInvoiceConfig ? editPermissionDeniedMessage : "Select parent field"}
                                  >
                                    <option value=""></option>
                                    {fields
                                      .filter(
                                        (f, i) =>
                                          i !== rowIdx &&
                                          f.type === 'array' &&
                                          f.name
                                      )
                                      .map((f) => (
                                        <option key={f.name} value={f.name}>
                                          {f.name}
                                        </option>
                                      ))}
                                  </select>
                                </td>
                                <td>
                                  <input
                                    type="text"
                                    className="editable-input"
                                    defaultValue={rowField.desc}
                                    onBlur={(e) =>
                                      handleFieldChange(
                                        rowIdx,
                                        'desc',
                                        e.target.value
                                      )
                                    }
                                    disabled={!canEditInvoiceConfig}
                                    title={!canEditInvoiceConfig ? editPermissionDeniedMessage : "Edit description"}
                                  />
                                </td>
                                <td style={{ textAlign: 'center' }}>
                                  <select
                                    className="editable-input"
                                    value={rowField.reconcile}
                                    onChange={(e) =>
                                      handleFieldChange(
                                        rowIdx,
                                        'reconcile',
                                        e.target.value
                                      )
                                    }
                                    disabled={!canEditInvoiceConfig}
                                    title={!canEditInvoiceConfig ? editPermissionDeniedMessage : "Select reconciliation option"}
                                  >
                                    {reconcileOptions.map((option) => (
                                      <option key={option} value={option}>
                                        {option}
                                      </option>
                                    ))}
                                  </select>
                                </td>
                                <td style={{ textAlign: 'center' }}>
                                  <input
                                    type="text"
                                    className="editable-input"
                                    value={rowField.use_LLM || ''}
                                    onChange={(e) =>
                                      handleFieldChange(rowIdx, 'use_LLM', e.target.value)
                                    }
                                    disabled={!canEditInvoiceConfig}
                                    title={!canEditInvoiceConfig ? editPermissionDeniedMessage : "Set LLM usage (true/false)"}
                                  />
                                </td>
                                <td style={{ textAlign: 'center' }}>
                                  <button
                                    className="delete-btn"
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={() => handleRemoveField(rowIdx)}
                                    // Only super_admin can delete, handled by canDeleteInvoiceConfig
                                    disabled={!canDeleteInvoiceConfig}
                                    title={!canDeleteInvoiceConfig ? deletePermissionDeniedMessage : "Delete field"}
                                  >
                                    <Trash2 size={16} />
                                  </button>
                                </td>
                                <td className="drag-handle" {...listeners} title={!canEditInvoiceConfig ? editPermissionDeniedMessage : "Drag to reorder"}>
                                  <GripVertical size={16} />
                                </td>
                              </>
                            )}
                          </SortableRow>
                        ))}
                      </tbody>
                    </SortableContext>
                  </table>
                </DndContext>
              </div>
            ) : (
              // Read-only table view once config is generated
              <div className="field-table-wrapper">
                <table className="field-table">
                  <thead>
                    <tr>
                      <th style={{ width: '5%' }}>Sr.</th>
                      {userRole === 'super_admin' && <th style={{ width: '15%' }}>Tenant Name</th>}
                      <th style={{ width: '25%' }}>Field Name</th>
                      <th style={{ width: '12%' }}>Type</th>
                      <th style={{ width: '12%' }}>Parent</th>
                      <th style={{ width: '30%' }}>Description</th>
                      <th style={{ width: '8%' }}>Rec.</th>
                      <th style={{ width: '8%' }}>LLM</th>
                    </tr>
                  </thead>
                  <tbody>
                    {fields.map((field, idx) => (
                      <tr key={idx}>
                        <td style={{ textAlign: 'center', color: '#6c757d' }}>
                          {idx + 1}
                        </td>
                        {userRole === 'super_admin' && (
                          <td>
                            <input
                              type="text"
                              value={field.tenant_name || 'N/A'}
                              disabled
                              className="readonly-input"
                            />
                          </td>
                        )}
                        <td>
                          <input
                            type="text"
                            value={field.name}
                            disabled
                            className="readonly-input"
                          />
                        </td>
                        <td>
                          <input
                            type="text"
                            value={field.type}
                            disabled
                            className="readonly-input"
                          />
                        </td>
                        <td>
                          <input
                            type="text"
                            value={field.parent || '—'}
                            disabled
                            className="readonly-input"
                          />
                        </td>
                        <td>
                          <input
                            type="text"
                            value={field.desc || '—'}
                            disabled
                            className="readonly-input"
                          />
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <input
                            type="text"
                            value={field.reconcile || 'None'}
                            disabled
                            className="readonly-input"
                          />
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <input
                            type="text"
                            value={field.use_LLM}
                            disabled
                            className="readonly-input"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {/* Action buttons for editable/read-only states */}
            {!tableConfigGenerated ? (
              <div className="footer-actions">
                <button
                  className="action-button primary-action"
                  onClick={handleAddField}
                  disabled={!canEditInvoiceConfig}
                  title={!canEditInvoiceConfig ? editPermissionDeniedMessage : "Add a new field to the configuration"}
                >
                  <Plus size={16} /> Add Field
                </button>
                <button
                  className="action-button primary-action"
                  onClick={handleSaveSchema}
                  disabled={!canSave || !canEditInvoiceConfig}
                  title={!canEditInvoiceConfig ? editPermissionDeniedMessage : "Save the current invoice structure"}
                >
                  <Save size={16} /> Save Structure
                </button>
              </div>
            ) : (
              <div className="footer-actions">
                <button
                  className="action-button secondary-action"
                  onClick={handleEditTable}
                  disabled={!canEditInvoiceConfig}
                  title={!canEditInvoiceConfig ? editPermissionDeniedMessage : "Edit the invoice structure table"}
                >
                  <Pencil size={16} /> Edit table
                </button>
              </div>
            )}
          </>
        )}
        {/* Render AutoApproveConfig or EmailConfig based on activeTab */}
        {activeTab === 'autoApprove' && <AutoApproveConfig />}
        {activeTab === 'email' && <EmailConfig />}
      </div>

      {/* Save confirmation dialog */}
      {showSaveDialog && (
        <div className="dialog-overlay">
          <div className="dialog-box">
            <p>
              Are you sure you want to save this structure? This will update the
              configuration for all new invoices.
            </p>
            <div className="dialog-actions">
              <button
                className="action-button secondary-action"
                onClick={cancelGenerate}
              >
                No, Cancel
              </button>
              <button
                className="action-button primary-action"
                onClick={confirmGenerate}
              >
                Yes, Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirmation dialog */}
      {showDeleteDialog && (
        <div className="dialog-overlay">
          <div className="dialog-box">
            <p>
              Are you sure you want to delete this field? This action cannot be undone.
            </p>
            <div className="dialog-actions">
              <button
                className="action-button secondary-action"
                onClick={cancelDeleteField}
              >
                No, Cancel
              </button>
              <button
                className="action-button primary-action"
                onClick={confirmDeleteField}
              >
                Yes, Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default InvoiceStrucDef;
