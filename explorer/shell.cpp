#include "reader.h"
#ifdef PIPPI_QA
constexpr GUID thumb = {0xd247132a, 0x8ed4, 0x404c, {0xb9, 0xdb, 0x44, 0x32, 0x0c, 0xf3, 0x61, 0xe9}};
constexpr GUID pane = {0x4a316598, 0xd759, 0x41a3, {0x8f, 0x09, 0xee, 0xa3, 0xc7, 0xc1, 0x73, 0x30}};
#else
constexpr GUID thumb = {0xb80880e8, 0x3ac6, 0x4527, {0xb1, 0x9a, 0xd3, 0xd7, 0xdb, 0x8a, 0x88, 0xc1}};
constexpr GUID pane = {0x8dccf3d2, 0x2c14, 0x432c, {0xb7, 0x0d, 0x1c, 0x77, 0xd2, 0x8a, 0x4c, 0x10}};
#endif

struct Handler : implements<Handler, IInitializeWithStream, IThumbnailProvider, IPreviewHandler,
                            IPreviewHandlerVisuals, IObjectWithSite, non_agile>
{
    com_ptr<IStream> src;
    com_ptr<IUnknown> site;
    Cover cover;
    HWND parent{}, child{};
    RECT rect{};
    HBITMAP pic{};
    UINT renderedSize = 0;
    COLORREF bg = GetSysColor(COLOR_WINDOW), fg = GetSysColor(COLOR_WINDOWTEXT);
    ~Handler() { Unload(); }
    HRESULT STDMETHODCALLTYPE Initialize(IStream *s, DWORD) noexcept override
    {
        if (!s)
            return E_INVALIDARG;
        if (src)
            return HRESULT_FROM_WIN32(ERROR_ALREADY_INITIALIZED);
        src.copy_from(s);
        return S_OK;
    }
    HRESULT STDMETHODCALLTYPE GetThumbnail(UINT size, HBITMAP *dst, WTS_ALPHATYPE *type) noexcept override
    {
        if (!dst || !type)
            return E_POINTER;
        *dst = nullptr;
        *type = WTSAT_UNKNOWN;
        if (!src)
            return E_UNEXPECTED;
        try
        {
            auto c = readCover(src.get());
            if (c.bytes.empty())
                return E_FAIL;
            *dst = decode(c, size);
            *type = WTSAT_ARGB;
            return S_OK;
        }
        catch (...)
        {
            return to_hresult();
        }
    }
#include "panel.inl"
    static LRESULT CALLBACK proc(HWND h, UINT msg, WPARAM wp, LPARAM lp, UINT_PTR, DWORD_PTR data)
    {
        auto self = reinterpret_cast<Handler *>(data);
        if (msg == WM_NCHITTEST)
            return DefWindowProcW(h, msg, wp, lp);
        if (msg == WM_MOUSEWHEEL)
        {
            self->wheel += GET_WHEEL_DELTA_WPARAM(wp);
            self->scroll(self->offset - self->wheel / 120 * MulDiv(60, GetDpiForWindow(h), 96));
            self->wheel %= 120;
            return 0;
        }
        if (msg == WM_VSCROLL)
        {
            SCROLLINFO si{sizeof(si), SIF_ALL};
            GetScrollInfo(h, SB_VERT, &si);
            int step = MulDiv(22, GetDpiForWindow(h), 96), pos = self->offset;
            switch (LOWORD(wp))
            {
            case SB_LINEUP:
                pos -= step;
                break;
            case SB_LINEDOWN:
                pos += step;
                break;
            case SB_PAGEUP:
                pos -= si.nPage;
                break;
            case SB_PAGEDOWN:
                pos += si.nPage;
                break;
            case SB_TOP:
                pos = 0;
                break;
            case SB_BOTTOM:
                pos = self->extent;
                break;
            case SB_THUMBPOSITION:
            case SB_THUMBTRACK:
                pos = si.nTrackPos;
                break;
            }
            self->scroll(pos);
            return 0;
        }
        if (msg == WM_PRINTCLIENT)
        {
            self->paint((HDC)wp);
            return 0;
        }
        if (msg == WM_PAINT)
        {
            PAINTSTRUCT ps;
            HDC dc = BeginPaint(h, &ps);
            self->paint(dc);
            EndPaint(h, &ps);
            return 0;
        }
        if (msg == WM_ERASEBKGND)
            return 1;
        if (msg == WM_NCDESTROY)
        {
            RemoveWindowSubclass(h, proc, 1);
            self->child = nullptr;
        }
        return DefSubclassProc(h, msg, wp, lp);
    }
    HRESULT STDMETHODCALLTYPE SetWindow(HWND host, const RECT *r) noexcept override
    {
        if (!r || !host)
            return E_INVALIDARG;
        parent = host;
        if (child)
            SetParent(child, host);
        return SetRect(r);
    }
    HRESULT STDMETHODCALLTYPE SetRect(const RECT *r) noexcept override
    {
        if (!r)
            return E_POINTER;
        rect = *r;
        if (child)
        {
            MoveWindow(child, r->left, r->top, r->right - r->left, r->bottom - r->top, TRUE);
            InvalidateRect(child, nullptr, TRUE);
        }
        return S_OK;
    }
    HRESULT STDMETHODCALLTYPE DoPreview() noexcept override
    {
        if (!src || !parent || child)
            return E_UNEXPECTED;
        try
        {
            cover = readCover(src.get(), true);
        }
        catch (...)
        {
            return to_hresult();
        }
        renderedSize = 0;
        offset = wheel = extent = 0;
        src = nullptr;
        child = CreateWindowExW(0, L"STATIC", L"", WS_CHILD | WS_CLIPSIBLINGS | SS_NOTIFY, 0, 0, 1, 1, parent,
                                nullptr, GetModuleHandleW(nullptr), nullptr);
        if (!child || !SetWindowSubclass(child, proc, 1, reinterpret_cast<DWORD_PTR>(this)))
        {
            Unload();
            return E_FAIL;
        }
        SetRect(&rect);
        ShowWindow(child, SW_SHOWNOACTIVATE);
        return S_OK;
    }
    HRESULT STDMETHODCALLTYPE Unload() noexcept override
    {
        if (child)
        {
            RemoveWindowSubclass(child, proc, 1);
            DestroyWindow(child);
            child = nullptr;
        }
        if (pic)
        {
            DeleteObject(pic);
            pic = nullptr;
        }
        cover = Cover{};
        src = nullptr;
        parent = nullptr;
        return S_OK;
    }
    HRESULT STDMETHODCALLTYPE SetFocus() noexcept override
    {
        if (child)
            ::SetFocus(child);
        return S_OK;
    }
    HRESULT STDMETHODCALLTYPE QueryFocus(HWND *h) noexcept override
    {
        if (!h)
            return E_POINTER;
        *h = GetFocus();
        return S_OK;
    }
    HRESULT STDMETHODCALLTYPE TranslateAccelerator(MSG *msg) noexcept override
    {
        if (site)
            if (auto frame = site.try_as<IPreviewHandlerFrame>())
                return frame->TranslateAccelerator(msg);
        return S_FALSE;
    }
    HRESULT STDMETHODCALLTYPE SetSite(IUnknown *s) noexcept override
    {
        site.copy_from(s);
        return S_OK;
    }
    HRESULT STDMETHODCALLTYPE GetSite(REFIID id, void **p) noexcept override
    {
        if (!p)
            return E_POINTER;
        *p = nullptr;
        return site ? site->QueryInterface(id, p) : E_FAIL;
    }
    HRESULT STDMETHODCALLTYPE SetBackgroundColor(COLORREF c) noexcept override
    {
        bg = c;
        if (child)
            InvalidateRect(child, nullptr, TRUE);
        return S_OK;
    }
    HRESULT STDMETHODCALLTYPE SetTextColor(COLORREF c) noexcept override
    {
        fg = c;
        if (child)
            InvalidateRect(child, nullptr, TRUE);
        return S_OK;
    }
    HRESULT STDMETHODCALLTYPE SetFont(const LOGFONTW *) noexcept override { return S_OK; }
};
struct Factory : implements<Factory, IClassFactory>
{
    HRESULT STDMETHODCALLTYPE CreateInstance(IUnknown *outer, REFIID id, void **p) noexcept override
    {
        if (!p)
            return E_POINTER;
        *p = nullptr;
        if (outer)
            return CLASS_E_NOAGGREGATION;
        try
        {
            return make_self<Handler>()->QueryInterface(id, p);
        }
        catch (...)
        {
            return to_hresult();
        }
    }
    HRESULT STDMETHODCALLTYPE LockServer(BOOL lock) noexcept override
    {
        if (lock)
            ++get_module_lock();
        else
            --get_module_lock();
        return S_OK;
    }
};
extern "C" HRESULT __stdcall DllGetClassObject(REFCLSID cls, REFIID id, void **p)
{
    if (!p)
        return E_POINTER;
    *p = nullptr;
    if (cls != thumb && cls != pane)
        return CLASS_E_CLASSNOTAVAILABLE;
    try
    {
        return make_self<Factory>()->QueryInterface(id, p);
    }
    catch (...)
    {
        return to_hresult();
    }
}
extern "C" HRESULT __stdcall DllCanUnloadNow()
{
    if (get_module_lock())
        return S_FALSE;
    clear_factory_cache();
    return S_OK;
}
