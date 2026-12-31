import { errorText } from './errorText';
import { Tag } from '../entities/Tag';
import { handleAuthResponse, getPostHeadersWithCsrf } from './authUtils';
import { extractUidFromSlug } from './slugUtils';
import { getApiPath } from '../config/paths';
import { getCsrfToken } from './csrfService';
import { useStore } from '../store/useStore';
import { withoutBuiltInTags } from './someday';

// Task/note/project create, update, and delete calls pass their request
// payload here so the cached per-tag counts on the Tags page don't go stale.
// Only payloads that actually touch `tags` (or removals, which always affect
// membership) trigger a refetch, so unrelated field updates (status toggles,
// project moves, etc.) don't cause extra requests.
export const refreshTagCountsIfTagsChanged = (payload?: {
    tags?: unknown;
}): void => {
    if (payload && !('tags' in payload)) return;

    useStore
        .getState()
        .tagsStore.refreshTags()
        .catch((error) =>
            console.error(
                'refreshTagCountsIfTagsChanged: Failed to refresh tags:',
                error
            )
        );
};

// The tags people manage. Someday has its own page, so it is left out.
// A scope (area_uid / project_uid) returns only the tags used inside it.
export const fetchTags = async (
    scope: { area_uid?: string; project_uid?: string } = {}
): Promise<Tag[]> => {
    try {
        const params = new URLSearchParams();
        if (scope.area_uid) params.set('area_uid', scope.area_uid);
        if (scope.project_uid) params.set('project_uid', scope.project_uid);
        const query = params.toString();
        const response = await fetch(
            getApiPath(query ? `tags?${query}` : 'tags'),
            {
                credentials: 'include',
                headers: {
                    Accept: 'application/json',
                    'Cache-Control': 'no-cache',
                },
            }
        );
        await handleAuthResponse(response, "Couldn't load tags. Try again.");
        return withoutBuiltInTags(await response.json());
    } catch (error) {
        console.error('Tags fetch error:', error);
        // Return empty array to prevent UI from breaking
        return [];
    }
};

export const createTag = async (tagData: Tag): Promise<Tag> => {
    const response = await fetch(getApiPath('tag'), {
        method: 'POST',
        credentials: 'include',
        headers: await getPostHeadersWithCsrf(),
        body: JSON.stringify(tagData),
    });

    if (!response.ok) {
        // Handle authentication errors first
        if (response.status === 401) {
            await handleAuthResponse(
                response,
                "Couldn't create tag. Try again."
            );
            return Promise.reject(new Error('Authentication required'));
        }

        // Try to get the specific error message from the response
        let errorMessage = "Couldn't create tag. Try again.";
        try {
            const errorData = await response.json();
            errorMessage = errorText(errorData.error || errorMessage);
        } catch {
            // If parsing fails, use default message
        }
        throw new Error(errorMessage);
    }

    return await response.json();
};

export const updateTag = async (tagUid: string, tagData: Tag): Promise<Tag> => {
    const response = await fetch(getApiPath(`tag/${tagUid}`), {
        method: 'PATCH',
        credentials: 'include',
        headers: await getPostHeadersWithCsrf(),
        body: JSON.stringify(tagData),
    });

    if (!response.ok) {
        // Handle authentication errors first
        if (response.status === 401) {
            await handleAuthResponse(
                response,
                "Couldn't update tag. Try again."
            );
        }

        // Try to get the specific error message from the response
        let errorMessage = "Couldn't update tag. Try again.";
        try {
            const errorData = await response.json();
            errorMessage = errorText(errorData.error || errorMessage);
        } catch {
            // If parsing fails, use default message
        }
        throw new Error(errorMessage);
    }

    return await response.json();
};

export const deleteTag = async (tagUid: string): Promise<void> => {
    const response = await fetch(getApiPath(`tag/${tagUid}`), {
        method: 'DELETE',
        credentials: 'include',
        headers: {
            Accept: 'application/json',
            'x-csrf-token': await getCsrfToken(),
        },
    });

    await handleAuthResponse(response, "Couldn't delete tag. Try again.");
};

export const fetchTagBySlug = async (uidSlug: string): Promise<Tag> => {
    // Extract uid from uidSlug using proper extraction function
    const uid = extractUidFromSlug(uidSlug);

    const response = await fetch(
        getApiPath(`tag?uid=${encodeURIComponent(uid)}`),
        {
            credentials: 'include',
            headers: {
                Accept: 'application/json',
            },
        }
    );

    await handleAuthResponse(response, "Couldn't load tag. Try again.");
    return await response.json();
};
