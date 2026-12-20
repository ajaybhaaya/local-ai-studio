import pywinauto
from pywinauto import Desktop

print('--- Scanning with pywinauto UIA ---')
try:
    d = Desktop(backend='uia')
    windows = d.windows()
    print(f'Total UIA windows: {len(windows)}')
    for w in windows:
        try:
            txt = w.window_text()
            cls = w.class_name()
            if txt:
                print(f'  Window: [{cls}] {txt}')
        except Exception as ex:
            pass
except Exception as e:
    print('UIA scan error:', e)

print('\n--- Scanning with pywinauto win32 ---')
try:
    d = Desktop(backend='win32')
    windows = d.windows()
    print(f'Total win32 windows: {len(windows)}')
    for w in windows:
        try:
            txt = w.window_text()
            if txt:
                print(f'  Win32: {txt}')
        except Exception as ex:
            pass
except Exception as e:
    print('Win32 scan error:', e)
