import { Project } from '../entities/Project';
import { handleAuthResponse } from './authUtils';
import { getApiPath } from '../config/paths';
import { getCsrfToken } from './csrfService';
import { refreshTagCountsIfTagsChanged } from './tagsService';

export const fetchProjects = async (
    stateFilter = 'all',
    areaFilter = ''
): Promise<Project[]> => {
    let url = 'projects';
    const params = new URLSearchParams();

    if (stateFilter !== 'all') params.append('state', stateFilter);
    if (areaFilter) params.append('area', areaFilter);
    if (params.toString()) url += `?${params.toString()}`;

    const response = await fetch(getApiPath(url), {
        credentials: 'include',
        headers: { Accept: 'application/json' },
    });

    await handleAuthResponse(response, "Couldn't load projects. Try again.");

    const data = await response.json();
    return data.projects || data;
};

export const fetchGroupedProjects = async (
    stateFilter = 'all',
    areaFilter = ''
): Promise<Record<string, Project[]>> => {
    let url = 'projects';
    const params = new URLSearchParams();

    params.append('grouped', 'true');
    if (stateFilter !== 'all') params.append('state', stateFilter);
    if (areaFilter) params.append('area', areaFilter);
    if (params.toString()) url += `?${params.toString()}`;

    const response = await fetch(getApiPath(url), {
        credentials: 'include',
        headers: { Accept: 'application/json' },
    });

    await handleAuthResponse(response, "Couldn't load projects. Try again.");

    const data = await response.json();
    return data;
};

export const fetchProjectById = async (projectId: string): Promise<Project> => {
    const response = await fetch(getApiPath(`project/${projectId}`), {
        credentials: 'include',
        headers: { Accept: 'application/json' },
    });

    await handleAuthResponse(
        response,
        "Couldn't load project details. Try again."
    );
    return await response.json();
};

export const createProject = async (
    projectData: Partial<Project>
): Promise<Project> => {
    const token = await getCsrfToken();
    const response = await fetch(getApiPath('project'), {
        method: 'POST',
        credentials: 'include',
        headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'x-csrf-token': token,
        },
        body: JSON.stringify(projectData),
    });

    await handleAuthResponse(response, "Couldn't create project. Try again.");
    const created = await response.json();
    refreshTagCountsIfTagsChanged(projectData);
    return created;
};

export const updateProject = async (
    projectUid: string,
    projectData: Partial<Project>
): Promise<Project> => {
    const token = await getCsrfToken();
    const response = await fetch(getApiPath(`project/${projectUid}`), {
        method: 'PATCH',
        credentials: 'include',
        headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'x-csrf-token': token,
        },
        body: JSON.stringify(projectData),
    });

    await handleAuthResponse(response, "Couldn't update project. Try again.");
    const updated = await response.json();
    refreshTagCountsIfTagsChanged(projectData);
    return updated;
};

// Marks a project done; completeOpenTasks also finishes its open
// one-off tasks.
export const completeProject = async (
    projectUid: string,
    completeOpenTasks = false
): Promise<{ project: Project; completed_tasks: number }> => {
    const token = await getCsrfToken();
    const response = await fetch(getApiPath(`project/${projectUid}/complete`), {
        method: 'POST',
        credentials: 'include',
        headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'x-csrf-token': token,
        },
        body: JSON.stringify({ complete_open_tasks: completeOpenTasks }),
    });

    await handleAuthResponse(response, "Couldn't complete project. Try again.");
    return response.json();
};

export const reorderProjects = async (projectUids: string[]): Promise<void> => {
    const token = await getCsrfToken();
    const response = await fetch(getApiPath('projects/order'), {
        method: 'PUT',
        credentials: 'include',
        headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'x-csrf-token': token,
        },
        body: JSON.stringify({ project_uids: projectUids }),
    });

    await handleAuthResponse(
        response,
        "Couldn't save project order. Try again."
    );
};

export const deleteProject = async (projectUid: string): Promise<void> => {
    if (!projectUid || projectUid === null || projectUid === undefined) {
        throw new Error('Cannot delete project: Invalid project UID');
    }

    console.log('Attempting to delete project with UID:', projectUid);

    const token = await getCsrfToken();
    const response = await fetch(getApiPath(`project/${projectUid}`), {
        method: 'DELETE',
        credentials: 'include',
        headers: {
            Accept: 'application/json',
            'x-csrf-token': token,
        },
    });

    console.log('Delete response status:', response.status);

    if (!response.ok) {
        const errorText = await response.text();
        console.error('Delete failed with response:', errorText);
        throw new Error(
            `Failed to delete project: ${response.status} - ${errorText}`
        );
    }

    await handleAuthResponse(response, "Couldn't delete project. Try again.");
    refreshTagCountsIfTagsChanged();
};

export const fetchProjectBySlug = async (uidSlug: string): Promise<Project> => {
    const response = await fetch(getApiPath(`project/${uidSlug}`), {
        credentials: 'include',
        headers: {
            Accept: 'application/json',
        },
    });

    await handleAuthResponse(response, "Couldn't load project. Try again.");
    return await response.json();
};
