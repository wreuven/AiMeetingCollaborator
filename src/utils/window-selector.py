#!/usr/bin/env python3
"""
Window Selector - Interactive utility to select a window for capture
Supports Linux (X11), macOS, and Windows
"""

import sys
import subprocess
import json
import platform

def get_windows_linux():
    """Get list of windows on Linux using wmctrl"""
    try:
        result = subprocess.run(
            ['wmctrl', '-l', '-x'],
            capture_output=True,
            text=True,
            check=True
        )

        windows = []
        for line in result.stdout.strip().split('\n'):
            if not line.strip():
                continue

            parts = line.split(None, 4)
            if len(parts) >= 5:
                window_id = parts[0]
                desktop = parts[1]
                window_class = parts[2]
                hostname = parts[3]
                title = parts[4]

                windows.append({
                    'id': window_id,
                    'class': window_class,
                    'title': title,
                    'desktop': desktop
                })

        return windows
    except FileNotFoundError:
        print("Error: wmctrl not found. Install with: sudo apt-get install wmctrl")
        sys.exit(1)
    except subprocess.CalledProcessError as e:
        print(f"Error running wmctrl: {e}")
        sys.exit(1)

def get_windows_macos():
    """Get list of windows on macOS"""
    # TODO: Implement macOS window listing
    print("macOS support coming soon. Use: osascript to list windows")
    return []

def get_windows_windows():
    """Get list of windows on Windows"""
    # TODO: Implement Windows window listing
    print("Windows support coming soon. Use: PowerShell Get-Process")
    return []

def filter_teams_windows(windows):
    """Filter for Microsoft Teams windows"""
    teams_keywords = ['teams', 'microsoft teams', 'teams meeting']

    filtered = []
    for win in windows:
        title_lower = win['title'].lower()
        class_lower = win['class'].lower()

        if any(keyword in title_lower or keyword in class_lower for keyword in teams_keywords):
            filtered.append(win)

    return filtered

def display_windows(windows, teams_only=False):
    """Display windows in a user-friendly format"""
    if not windows:
        print("No windows found.")
        return

    print(f"\n{'='*70}")
    print(f"{'ID':<15} {'Title':<40} {'Class':<15}")
    print(f"{'='*70}")

    for i, win in enumerate(windows, 1):
        title = win['title'][:37] + '...' if len(win['title']) > 40 else win['title']
        wclass = win['class'].split('.')[0][:12] + '...' if len(win['class']) > 15 else win['class'].split('.')[0]

        print(f"{i:<3} {win['id']:<12} {title:<40} {wclass:<15}")

    print(f"{'='*70}\n")

def select_window_interactive(windows):
    """Allow user to interactively select a window"""
    while True:
        try:
            choice = input("Select window number (or 'q' to quit): ").strip()

            if choice.lower() == 'q':
                sys.exit(0)

            idx = int(choice) - 1
            if 0 <= idx < len(windows):
                return windows[idx]
            else:
                print(f"Invalid choice. Please enter 1-{len(windows)}")
        except ValueError:
            print("Invalid input. Please enter a number.")
        except KeyboardInterrupt:
            print("\nCancelled.")
            sys.exit(0)

def main():
    """Main window selection interface"""
    print("=" * 70)
    print("WINDOW SELECTOR - Choose a window to capture")
    print("=" * 70)

    # Detect platform
    system = platform.system()

    if system == "Linux":
        windows = get_windows_linux()
    elif system == "Darwin":
        windows = get_windows_macos()
    elif system == "Windows":
        windows = get_windows_windows()
    else:
        print(f"Unsupported platform: {system}")
        sys.exit(1)

    if not windows:
        print("No windows found.")
        sys.exit(1)

    # Filter for Teams windows
    teams_windows = filter_teams_windows(windows)

    if teams_windows:
        print(f"\n🎯 Found {len(teams_windows)} Microsoft Teams window(s):")
        display_windows(teams_windows)

        print("\nOther options:")
        print("  [a] Show ALL windows")
        print("  [q] Quit")

        choice = input("\nSelect window number, or 'a' for all windows: ").strip().lower()

        if choice == 'q':
            sys.exit(0)
        elif choice == 'a':
            print("\nAll windows:")
            display_windows(windows)
            selected = select_window_interactive(windows)
        else:
            try:
                idx = int(choice) - 1
                if 0 <= idx < len(teams_windows):
                    selected = teams_windows[idx]
                else:
                    print(f"Invalid choice. Showing all windows.")
                    display_windows(windows)
                    selected = select_window_interactive(windows)
            except ValueError:
                print("Invalid input. Showing all windows.")
                display_windows(windows)
                selected = select_window_interactive(windows)
    else:
        print("\nNo Teams windows found. Showing all windows:")
        display_windows(windows)
        selected = select_window_interactive(windows)

    # Output selected window as JSON
    print("\n✅ Selected window:")
    print(f"   Title: {selected['title']}")
    print(f"   ID: {selected['id']}")
    print(f"   Class: {selected['class']}")

    # Output JSON for script consumption
    print("\nJSON Output:")
    print(json.dumps(selected, indent=2))

    return selected

if __name__ == "__main__":
    main()
