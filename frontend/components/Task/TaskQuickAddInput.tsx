import React, { forwardRef, useState } from 'react';
import { useStore } from '../../store/useStore';
import QuickCaptureInput, {
    QuickCaptureInputHandle,
} from '../Inbox/QuickCaptureInput';

interface TaskQuickAddInputProps {
    placeholder: string;
    ariaLabel?: string;
    autoFocus?: boolean;
    // Resolves to false when the task was not created, which brings the text
    // back.
    onAdd: (name: string) => Promise<boolean | void> | void;
    onTextChange?: (text: string) => void;
}

// The one-line "add a task" box of a list. It completes #tags, +projects,
// @people and ~areas like the capture box, and empties once Enter adds it.
// An add button next to it calls submit() on the ref.
const TaskQuickAddInput = forwardRef<
    QuickCaptureInputHandle,
    TaskQuickAddInputProps
>(({ placeholder, ariaLabel, autoFocus = false, onAdd, onTextChange }, ref) => {
    const projects = useStore((state) => state.projectsStore?.projects);
    const [box, setBox] = useState({ key: 0, text: '' });
    const reopen = (text: string) =>
        setBox((previous) => ({ key: previous.key + 1, text }));

    return (
        <QuickCaptureInput
            key={box.key}
            ref={ref}
            mode="edit"
            bare
            multiline={false}
            createMissing={false}
            hidePrimaryButton
            autoFocus={autoFocus || box.key > 0}
            initialValue={box.text}
            projects={projects ?? []}
            placeholder={placeholder}
            ariaLabel={ariaLabel ?? placeholder}
            onTextChange={onTextChange}
            onEscape={() => reopen('')}
            onSubmitOverride={async (text) => {
                if (!text) return;
                reopen('');
                if ((await onAdd(text)) === false) reopen(text);
            }}
        />
    );
});

TaskQuickAddInput.displayName = 'TaskQuickAddInput';

export default TaskQuickAddInput;
