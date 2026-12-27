import {
    Template,
    MarketplaceTemplate,
    CloneTemplateOptions,
    SaveAsTemplateOptions,
} from '../entities/Template';
import { Project } from '../entities/Project';
import { handleAuthResponse } from './authUtils';
import { getApiPath } from '../config/paths';
import { getCsrfToken } from './csrfService';

export const fetchTemplates = async (): Promise<Template[]> => {
    const response = await fetch(getApiPath('templates'), {
        credentials: 'include',
        headers: { Accept: 'application/json' },
    });
    await handleAuthResponse(response, "Couldn't load templates. Try again.");
    const data = await response.json();
    return data.templates || [];
};

export const fetchTemplate = async (uid: string): Promise<Template> => {
    const response = await fetch(getApiPath(`template/${uid}`), {
        credentials: 'include',
        headers: { Accept: 'application/json' },
    });
    await handleAuthResponse(response, "Couldn't load template. Try again.");
    return await response.json();
};

export const createTemplate = async (
    data: Partial<Template>
): Promise<Template> => {
    const token = await getCsrfToken();
    const response = await fetch(getApiPath('template'), {
        method: 'POST',
        credentials: 'include',
        headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'x-csrf-token': token,
        },
        body: JSON.stringify(data),
    });
    await handleAuthResponse(response, "Couldn't create template. Try again.");
    return await response.json();
};

export const updateTemplate = async (
    uid: string,
    data: Partial<Template>
): Promise<Template> => {
    const token = await getCsrfToken();
    const response = await fetch(getApiPath(`template/${uid}`), {
        method: 'PATCH',
        credentials: 'include',
        headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'x-csrf-token': token,
        },
        body: JSON.stringify(data),
    });
    await handleAuthResponse(response, "Couldn't update template. Try again.");
    return await response.json();
};

export const deleteTemplate = async (uid: string): Promise<void> => {
    const token = await getCsrfToken();
    const response = await fetch(getApiPath(`template/${uid}`), {
        method: 'DELETE',
        credentials: 'include',
        headers: { Accept: 'application/json', 'x-csrf-token': token },
    });
    await handleAuthResponse(response, "Couldn't delete template. Try again.");
};

export const saveProjectAsTemplate = async (
    projectUid: string,
    options: SaveAsTemplateOptions = {}
): Promise<Template> => {
    const token = await getCsrfToken();
    const response = await fetch(
        getApiPath(`project/${projectUid}/save-as-template`),
        {
            method: 'POST',
            credentials: 'include',
            headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json',
                'x-csrf-token': token,
            },
            body: JSON.stringify(options),
        }
    );
    await handleAuthResponse(
        response,
        "Couldn't save project as template. Try again."
    );
    return await response.json();
};

export const cloneTemplate = async (
    templateUid: string,
    options: CloneTemplateOptions = {}
): Promise<Project> => {
    const token = await getCsrfToken();
    const response = await fetch(getApiPath(`template/${templateUid}/clone`), {
        method: 'POST',
        credentials: 'include',
        headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'x-csrf-token': token,
        },
        body: JSON.stringify(options),
    });
    await handleAuthResponse(response, "Couldn't clone template. Try again.");
    return await response.json();
};

export const fetchMarketplaceTemplates = async (
    query: Record<string, string> = {}
): Promise<MarketplaceTemplate[]> => {
    const qs = new URLSearchParams(query).toString();
    const url = `marketplace/templates${qs ? '?' + qs : ''}`;
    const response = await fetch(getApiPath(url), {
        credentials: 'include',
        headers: { Accept: 'application/json' },
    });
    await handleAuthResponse(
        response,
        "Couldn't load marketplace templates. Try again."
    );
    const data = await response.json();
    return data.templates || [];
};

export const fetchMarketplaceTemplate = async (
    uid: string
): Promise<MarketplaceTemplate> => {
    const response = await fetch(getApiPath(`marketplace/templates/${uid}`), {
        credentials: 'include',
        headers: { Accept: 'application/json' },
    });
    await handleAuthResponse(
        response,
        "Couldn't load marketplace template. Try again."
    );
    return await response.json();
};

export const installMarketplaceTemplate = async (
    uid: string
): Promise<Template> => {
    const token = await getCsrfToken();
    const response = await fetch(
        getApiPath(`marketplace/templates/${uid}/install`),
        {
            method: 'POST',
            credentials: 'include',
            headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json',
                'x-csrf-token': token,
            },
            body: JSON.stringify({}),
        }
    );
    await handleAuthResponse(
        response,
        "Couldn't install marketplace template. Try again."
    );
    return await response.json();
};
