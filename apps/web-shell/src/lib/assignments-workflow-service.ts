import type {
  AssignmentResponse,
  SearchAssignmentsQuery,
  SearchAssignmentsResponse,
  CreateAssignmentInput,
  UpdateAssignmentInput,
  ApplicationResponse,
  CreateApplicationInput,
  UpdateApplicationStatusInput,
  AcceptApplicationInput,
  AssignmentStatus,
  ApplicationStatus,
  MediaAssetResponse,
} from '@creatorconnect/contracts';

import { getWorkflowApiBaseUrl } from './env';
import { putToPresignedUrl, type InitiateUploadResult } from './media-upload';

const API_BASE_URL = getWorkflowApiBaseUrl();

export class AssignmentsWorkflowService {
  constructor(private baseUrl: string = API_BASE_URL) {}

  private getAuthHeaders(token?: string): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
  }

  // ==============================================================================
  // Assignment Discovery & Search (G01, G02)
  // ==============================================================================

  async searchAssignments(
    query: SearchAssignmentsQuery = {},
    token?: string,
  ): Promise<SearchAssignmentsResponse> {
    const params = new URLSearchParams();
    if (query.q) params.set('q', query.q);
    if (query.categoryId) params.set('categoryId', query.categoryId);
    if (query.budgetMin !== undefined) params.set('budgetMin', String(query.budgetMin));
    if (query.budgetMax !== undefined) params.set('budgetMax', String(query.budgetMax));
    if (query.isRemote !== undefined) params.set('isRemote', String(query.isRemote));
    if (query.location) params.set('location', query.location);
    if (query.cursor) params.set('cursor', query.cursor);
    if (query.limit !== undefined) params.set('limit', String(query.limit));

    const qs = params.toString();
    const url = `${this.baseUrl}/api/v1/discovery/assignments${qs ? `?${qs}` : ''}`;

    const res = await fetch(url, {
      method: 'GET',
      headers: this.getAuthHeaders(token),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to search assignments.');
    }

    return await res.json();
  }

  // ==============================================================================
  // Assignment CRUD & Lifecycle (G03, G04, G05, G06, G07)
  // ==============================================================================

  /**
   * Lists published assignments via GET /api/v1/assignments with optional status/category filters.
   */
  async listPublicAssignments(
    filters: { status?: string; category?: string; q?: string } = {},
    token?: string,
  ): Promise<AssignmentResponse[]> {
    const params = new URLSearchParams();
    if (filters.status) params.set('status', filters.status);
    if (filters.category) params.set('category', filters.category);
    if (filters.q) params.set('q', filters.q);

    const qs = params.toString() ? `?${params.toString()}` : '';
    const res = await fetch(`${this.baseUrl}/api/v1/assignments${qs}`, {
      method: 'GET',
      headers: this.getAuthHeaders(token),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to load assignments.');
    }
    return await res.json();
  }

  async getAssignment(id: string, token?: string): Promise<AssignmentResponse> {
    const res = await fetch(`${this.baseUrl}/api/v1/assignments/${id}`, {
      method: 'GET',
      headers: this.getAuthHeaders(token),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || `Assignment ${id} not found.`);
    }

    return await res.json();
  }

  async getBrandAssignments(token?: string): Promise<AssignmentResponse[]> {
    const res = await fetch(`${this.baseUrl}/api/v1/assignments/mine`, {
      method: 'GET',
      headers: this.getAuthHeaders(token),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to fetch brand assignments.');
    }

    return await res.json();
  }

  async createAssignment(
    input: CreateAssignmentInput,
    token?: string,
    idempotencyKey?: string,
  ): Promise<AssignmentResponse> {
    const res = await fetch(`${this.baseUrl}/api/v1/assignments`, {
      method: 'POST',
      headers: {
        ...this.getAuthHeaders(token),
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
      },
      body: JSON.stringify(input),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to create assignment brief.');
    }

    return await res.json();
  }

  async updateAssignment(
    id: string,
    input: UpdateAssignmentInput,
    token?: string,
  ): Promise<AssignmentResponse> {
    const res = await fetch(`${this.baseUrl}/api/v1/assignments/${id}`, {
      method: 'PUT',
      headers: this.getAuthHeaders(token),
      body: JSON.stringify(input),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to update assignment brief.');
    }

    return await res.json();
  }

  async publishAssignment(
    id: string,
    version: number,
    token?: string,
  ): Promise<AssignmentResponse> {
    const res = await fetch(`${this.baseUrl}/api/v1/assignments/${id}/publish`, {
      method: 'POST',
      headers: this.getAuthHeaders(token),
      body: JSON.stringify({ version }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to publish assignment brief.');
    }

    return await res.json();
  }

  async closeAssignment(id: string, version: number, token?: string): Promise<AssignmentResponse> {
    const res = await fetch(`${this.baseUrl}/api/v1/assignments/${id}/close`, {
      method: 'POST',
      headers: this.getAuthHeaders(token),
      body: JSON.stringify({ version }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to close assignment.');
    }

    return await res.json();
  }

  async deleteAssignment(id: string, token?: string): Promise<{ success: boolean }> {
    const res = await fetch(`${this.baseUrl}/api/v1/assignments/${id}`, {
      method: 'DELETE',
      headers: this.getAuthHeaders(token),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to delete assignment.');
    }

    return { success: true };
  }

  // ==============================================================================
  // Applications & Proposals (G08, G09)
  // ==============================================================================

  async submitProposal(
    assignmentId: string,
    input: CreateApplicationInput,
    token?: string,
  ): Promise<ApplicationResponse> {
    const res = await fetch(`${this.baseUrl}/api/v1/assignments/${assignmentId}/apply`, {
      method: 'POST',
      headers: this.getAuthHeaders(token),
      body: JSON.stringify(input),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to submit proposal.');
    }

    return await res.json();
  }

  async getAssignmentApplications(
    assignmentId: string,
    token?: string,
  ): Promise<ApplicationResponse[]> {
    const res = await fetch(`${this.baseUrl}/api/v1/assignments/${assignmentId}/applications`, {
      method: 'GET',
      headers: this.getAuthHeaders(token),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to fetch proposals for this assignment.');
    }

    return await res.json();
  }

  async getMyApplications(token?: string): Promise<ApplicationResponse[]> {
    const res = await fetch(`${this.baseUrl}/api/v1/applications/mine`, {
      method: 'GET',
      headers: this.getAuthHeaders(token),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to fetch submitted proposals.');
    }

    return await res.json();
  }

  async updateApplicationStatus(
    applicationId: string,
    input: UpdateApplicationStatusInput,
    token?: string,
  ): Promise<ApplicationResponse> {
    const res = await fetch(`${this.baseUrl}/api/v1/applications/${applicationId}/status`, {
      method: 'PUT',
      headers: this.getAuthHeaders(token),
      body: JSON.stringify(input),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to update proposal status.');
    }

    return await res.json();
  }

  async acceptApplication(
    applicationId: string,
    input: AcceptApplicationInput,
    token?: string,
  ): Promise<any> {
    const res = await fetch(`${this.baseUrl}/api/v1/applications/${applicationId}/accept`, {
      method: 'POST',
      headers: this.getAuthHeaders(token),
      body: JSON.stringify(input),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to accept proposal and initialize project engagement.');
    }

    return await res.json();
  }

  /**
   * Submits a pitch to /api/v1/assignments/:id/applications with Idempotency-Key.
   */
  async submitPitchIdempotent(
    assignmentId: string,
    input: CreateApplicationInput,
    idempotencyKey: string,
    token?: string,
  ): Promise<ApplicationResponse> {
    const res = await fetch(`${this.baseUrl}/api/v1/assignments/${assignmentId}/applications`, {
      method: 'POST',
      headers: {
        ...this.getAuthHeaders(token),
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify(input),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const error = new Error(err.detail || err.message || 'Failed to submit pitch.');
      (error as { status?: number }).status = res.status;
      throw error;
    }
    return await res.json();
  }

  /**
   * Transitions proposal status via PATCH /api/v1/applications/:id/status (real route).
   */
  async transitionApplicationStatus(
    applicationId: string,
    input: UpdateApplicationStatusInput,
    token?: string,
  ): Promise<ApplicationResponse> {
    const res = await fetch(`${this.baseUrl}/api/v1/applications/${applicationId}/status`, {
      method: 'PATCH',
      headers: this.getAuthHeaders(token),
      body: JSON.stringify(input),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to transition proposal status.');
    }
    return await res.json();
  }

  /**
   * Withdraws a submitted proposal (creator action).
   */
  async withdrawApplication(applicationId: string, token?: string): Promise<ApplicationResponse> {
    const res = await fetch(`${this.baseUrl}/api/v1/applications/${applicationId}/withdraw`, {
      method: 'POST',
      headers: this.getAuthHeaders(token),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to withdraw application.');
    }
    return await res.json();
  }

  /**
   * Accepts an application atomically via POST /api/v1/assignments/:assignmentId/accept.
   */
  async hireApplicantForAssignment(
    assignmentId: string,
    input: AcceptApplicationInput & { applicationId: string },
    idempotencyKey: string,
    token?: string,
  ): Promise<ApplicationResponse> {
    const res = await fetch(`${this.baseUrl}/api/v1/assignments/${assignmentId}/accept`, {
      method: 'POST',
      headers: {
        ...this.getAuthHeaders(token),
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify(input),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to select and hire applicant.');
    }
    return await res.json();
  }

  /**
   * Fetches live escrow balance for a project via GET /api/v1/payments/projects/:id/escrow.
   */
  async getProjectEscrow(
    projectId: string,
    token?: string,
  ): Promise<{ projectId: string; balance: number; currency: string }> {
    const res = await fetch(`${this.baseUrl}/api/v1/payments/projects/${projectId}/escrow`, {
      method: 'GET',
      headers: this.getAuthHeaders(token),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to fetch project escrow balance.');
    }
    return await res.json();
  }

  /**
   * Uploads a brief reference or deliverable attachment via S3 presigned URL pipeline.
   */
  async uploadMediaAsset(
    file: File,
    purpose: 'GENERAL' | 'DELIVERABLE',
    token?: string,
  ): Promise<{
    assetId: string;
    filename: string;
    mimeType: string;
    byteSize: number;
    status: MediaAssetResponse['status'];
  }> {
    const mime = file.type || 'application/octet-stream';
    const mediaType = mime.startsWith('image/')
      ? 'IMAGE'
      : mime.startsWith('video/')
        ? 'VIDEO'
        : mime.startsWith('audio/')
          ? 'AUDIO'
          : 'DOCUMENT';

    const initRes = await fetch(`${this.baseUrl}/api/v1/media/uploads/initiate`, {
      method: 'POST',
      headers: this.getAuthHeaders(token),
      body: JSON.stringify({
        originalName: file.name,
        mimeType: mime,
        byteSize: file.size,
        mediaType,
        purpose,
      }),
    });
    if (!initRes.ok) {
      const err = await initRes.json().catch(() => ({}));
      throw new Error(err.detail || err.message || 'Failed to initiate upload session.');
    }

    const initiated: InitiateUploadResult = await initRes.json();

    await putToPresignedUrl({
      uploadUrl: initiated.uploadUrl,
      file,
      requiredHeaders: initiated.requiredHeaders,
    });

    const completeRes = await fetch(
      `${this.baseUrl}/api/v1/media/uploads/${encodeURIComponent(initiated.uploadId)}/complete`,
      {
        method: 'POST',
        headers: this.getAuthHeaders(token),
        body: JSON.stringify({}),
      },
    );
    if (!completeRes.ok) {
      const err = await completeRes.json().catch(() => ({}));
      throw new Error(err.detail || err.message || 'Failed to complete upload verification.');
    }

    const asset: MediaAssetResponse = await completeRes.json();
    return {
      assetId: asset.id || initiated.assetId,
      filename: file.name,
      mimeType: mime,
      byteSize: file.size,
      status: asset.status,
    };
  }
}

// ==============================================================================
// Design System & Presentation Helpers
// ==============================================================================

export function formatMinorUnitsToCurrency(amountPaise: number, currency: string = 'INR'): string {
  const units = amountPaise / 100;
  if (currency === 'INR') {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(units);
  }
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(units);
}

export function getAssignmentStatusBadgeVariant(status: AssignmentStatus): {
  label: string;
  bg: string;
  text: string;
  border: string;
} {
  switch (status) {
    case 'PUBLISHED':
      return {
        label: 'Active & Open',
        bg: 'bg-[#B6E09B]/20',
        text: 'text-[#2D6A2E]',
        border: 'border-[#B6E09B]',
      };
    case 'DRAFT':
      return {
        label: 'Draft',
        bg: 'bg-[#F2ECE1]',
        text: 'text-[#6F675E]',
        border: 'border-[#E7E0D5]',
      };
    case 'IN_PROGRESS':
      return {
        label: 'In Engagement',
        bg: 'bg-[#FFD64A]/25',
        text: 'text-[#875A00]',
        border: 'border-[#FFD64A]',
      };
    case 'COMPLETED':
      return {
        label: 'Completed',
        bg: 'bg-[#C9B6F7]/20',
        text: 'text-[#4F3690]',
        border: 'border-[#C9B6F7]',
      };
    case 'CLOSED':
      return {
        label: 'Closed',
        bg: 'bg-zinc-100',
        text: 'text-zinc-600',
        border: 'border-zinc-300',
      };
    default:
      return {
        label: status,
        bg: 'bg-[#F2ECE1]',
        text: 'text-[#14110F]',
        border: 'border-[#E7E0D5]',
      };
  }
}

export function getApplicationStatusBadgeVariant(status: ApplicationStatus): {
  label: string;
  bg: string;
  text: string;
  border: string;
} {
  switch (status) {
    case 'ACCEPTED':
      return {
        label: 'Hired & Active',
        bg: 'bg-[#B6E09B]/20',
        text: 'text-[#2D6A2E]',
        border: 'border-[#B6E09B]',
      };
    case 'SHORTLISTED':
      return {
        label: 'Shortlisted',
        bg: 'bg-[#C9B6F7]/25',
        text: 'text-[#4F3690]',
        border: 'border-[#C9B6F7]',
      };
    case 'SUBMITTED':
      return {
        label: 'Under Review',
        bg: 'bg-[#FFD64A]/25',
        text: 'text-[#875A00]',
        border: 'border-[#FFD64A]',
      };
    case 'REJECTED':
      return {
        label: 'Declined',
        bg: 'bg-[#FFB6C8]/25',
        text: 'text-[#A02842]',
        border: 'border-[#FFB6C8]',
      };
    case 'WITHDRAWN':
      return {
        label: 'Withdrawn',
        bg: 'bg-zinc-100',
        text: 'text-zinc-500',
        border: 'border-zinc-300',
      };
    default:
      return {
        label: status,
        bg: 'bg-[#F2ECE1]',
        text: 'text-[#14110F]',
        border: 'border-[#E7E0D5]',
      };
  }
}

export const assignmentsWorkflowService = new AssignmentsWorkflowService();
