/**
 * @file permissions.js
 * @description Defines the access control list (ACL) for different user roles
 * based on the provided permissions matrix.
 */
import { loadSecure } from "./utils/secureStorage"; // adjust path if needed

/**
 * PERMISSIONS object defines what each role can view, edit, and delete.
 *
 * Structure:
 * {
 * [roleName]: {
 * canView: string[],   // Array of paths or feature identifiers that the role can view.
 * canEdit: string[],
 * canDelete: string[]
 * }
 * }
 */
export const PERMISSIONS = {
    requester: {
        canView: [
            '/dashboard',
            '/new-request',
            '/requests',
            '/reports',
        ],
        canEdit: [
            'reimbursement_request_edit',
        ],
        canDelete: [
            'reimbursement_request_delete',
        ],
    },
    approver: {
        canView: [
            '/dashboard',
            '/approve-requests',
            '/reports',
        ],
        canEdit: [
            'reimbursement_request_edit',
        ],
        canDelete: [
            'reimbursement_request_delete',
        ],
    },
    tenant_admin: {
        canView: [
            '/dashboard',
            '/erp-integration',
            '/reports',
            '/masters',
            '/parameters',
        ],
        canEdit: [
            'reimbursement_request_edit',
        ],
        canDelete: [
            'reimbursement_request_delete',
        ],
    },
    super_admin: {
        canView: [
            '/dashboard',
            '/erp-integration',
            '/reports',
            '/masters',
            '/parameters',
            '/users',
            '/tenantreg',
        ],
        canEdit: [
            'reimbursement_request_edit',
        ],
        canDelete: [
            'reimbursement_request_delete',
        ],
    },
    // A fallback role with minimal access
    guest: {
        canView: ['/dashboard'],
        canEdit: [],
        canDelete: [],
    },
};

/**
 * Helper function to check if a user has permission to view a specific path.
 *
 * @param {string} role - The role of the current user.
 * @param {string} path - The path to check permission for.
 * @returns {boolean} - True if the role has view permission, false otherwise.
 */
export const canUserView = (role, path) => {
    const rolePermissions = PERMISSIONS[role] || PERMISSIONS.guest;
    return rolePermissions.canView.includes(path);
};

/**
 * Helper function to check if a user has permission to edit a specific feature.
 *
 * @param {string} role - The role of the current user.
 * @param {string} feature - The feature identifier to check permission for.
 * @returns {boolean} - True if the role has edit permission, false otherwise.
 */
export const canUserEdit = (role, feature) => {
    const rolePermissions = PERMISSIONS[role] || PERMISSIONS.guest;
    return rolePermissions.canEdit.includes(feature);
};

/**
 * Helper function to check if a user has permission to delete a specific feature.
 *
 * @param {string} role - The role of the current user.
 * @param {string} feature - The feature identifier to check permission for.
 * @returns {boolean} - True if the role has delete permission, false otherwise.
 */
export const canUserDelete = (role, feature) => {
    const rolePermissions = PERMISSIONS[role] || PERMISSIONS.guest;
    return rolePermissions.canDelete.includes(feature);
};

/**
 * Get the stored user and token from secure storage (encrypted IndexedDB).
 * @returns {Promise<{user: object|null, token: string|null}>}
 */
export async function getStoredAuth() {
  const user = await loadSecure("user");
  const token = await loadSecure("token");
  return { user, token };
}
