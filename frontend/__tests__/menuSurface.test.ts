import fs from 'fs';
import path from 'path';

// Popups that open with the menu animation but are not menus.
const NOT_MENUS = [
    'PhoneBar.tsx',
    'BannerEditModal.tsx',
    'MarkdownRenderer.tsx',
    'PomodoroTimer.tsx',
];

const sourceFiles = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            return entry.name === '__tests__' ? [] : sourceFiles(full);
        }
        return entry.name.endsWith('.tsx') ? [full] : [];
    });

describe('open menus', () => {
    it('use the shared menu surface, so they stand out in dark mode', () => {
        const missing = sourceFiles(path.join(__dirname, '../components'))
            .filter((file) => !NOT_MENUS.includes(path.basename(file)))
            .flatMap((file) =>
                fs
                    .readFileSync(file, 'utf8')
                    .split('\n')
                    .filter(
                        (line) =>
                            line.includes('animate-menu-in') &&
                            !line.includes('menu-surface')
                    )
                    .map((line) => `${path.basename(file)}: ${line.trim()}`)
            );

        expect(missing).toEqual([]);
    });
});
