#pragma once
#define NOMINMAX
#include <windows.h>
#include <shobjidl.h>
#include <thumbcache.h>
#include <wincodec.h>
#include <commctrl.h>
#include <winrt/Windows.Foundation.Collections.h>
#include <winrt/Windows.Data.Json.h>
#include <vector>
#include <string>
#include <cmath>
#include <algorithm>

using namespace winrt;
using namespace Windows::Data::Json;
using std::wstring;
inline void valid(bool ok)
{
    if (!ok)
        throw hresult_error(HRESULT_FROM_WIN32(ERROR_INVALID_DATA));
}
inline void readAt(IStream *s, ULONGLONG start, void *p, ULONG n)
{
    LARGE_INTEGER off{};
    off.QuadPart = start;
    check_hresult(s->Seek(off, STREAM_SEEK_SET, nullptr));
    ULONG got = 0;
    check_hresult(s->Read(p, n, &got));
    valid(got == n);
}
inline UINT indexOf(JsonObject const &o, const wchar_t *k, double def = -1)
{
    double n = o.GetNamedNumber(k, def);
    valid(n >= 0 && n <= 4294967295.0 && n == floor(n));
    return (UINT)n;
}
inline wstring label(hstring const &s)
{
    wstring r(s.c_str(), std::min<size_t>(s.size(), 180));
    for (auto &c : r)
        if (c < 32 || (c >= 0x202a && c <= 0x202e))
            c = L' ';
    return r;
}
#include "details.h"
struct Cover
{
    Details info;
    wstring title, author, version;
    std::vector<BYTE> bytes;
};
inline Cover readCover(IStream *s, bool full = false)
{
    DWORD head[5];
    readAt(s, 0, head, sizeof head);
    valid(head[0] == 0x46546c67 && head[1] == 2 && head[4] == 0x4e4f534a);
    const DWORD len = head[3];
    valid(len > 0 && len % 4 == 0 && len <= (full ? 16u : 8u) * 1024 * 1024 && len + 28 <= head[2]);
    std::string json(len, 0);
    readAt(s, 20, json.data(), len);
    auto doc = JsonObject::Parse(to_hstring(json));
    auto ext = doc.GetNamedObject(L"extensions");
    bool modern = ext.HasKey(L"VRMC_vrm");
    auto meta = ext.GetNamedObject(modern ? L"VRMC_vrm" : L"VRM").GetNamedObject(L"meta");
    Cover c;
    if (full)
    {
        c.info.modern = modern;
        try
        {
            permissions(c.info, meta);
        }
        catch (...)
        {
        }
        try
        {
            inspect(c.info, s, doc, ext.GetNamedObject(modern ? L"VRMC_vrm" : L"VRM"), len, head[2]);
        }
        catch (...)
        {
        }
    }
    c.version = modern ? L"VRM 1.0" : L"VRM 0.x";
    c.title = label(meta.GetNamedString(modern ? L"name" : L"title", L""));
    if (modern)
    {
        auto authors = meta.GetNamedArray(L"authors", nullptr);
        if (authors && authors.Size())
            c.author = label(authors.GetStringAt(0));
    }
    else
        c.author = label(meta.GetNamedString(L"author", L""));
    if (c.title.empty())
        c.title = L"VRM";
    try
    {
        UINT img = modern ? indexOf(meta, L"thumbnailImage")
                          : indexOf(doc.GetNamedArray(L"textures").GetObjectAt(indexOf(meta, L"texture")),
                                    L"source");
        auto image = doc.GetNamedArray(L"images").GetObjectAt(img);
        auto v = doc.GetNamedArray(L"bufferViews").GetObjectAt(indexOf(image, L"bufferView"));
        valid(indexOf(v, L"buffer", 0) == 0);
        UINT size = indexOf(v, L"byteLength"), start = indexOf(v, L"byteOffset", 0);
        DWORD bin[2];
        readAt(s, 20 + len, bin, 8);
        valid(bin[1] == 0x004e4942 && bin[0] <= head[2] - 28 - len &&
              size >= 8 && size <= (full ? 32u : 8u) * 1024 * 1024);
        valid(start <= bin[0] && size <= bin[0] - start);
        c.bytes.resize(size);
        readAt(s, ULONGLONG(28) + len + start, c.bytes.data(), size);
    }
    catch (...)
    {
        c.bytes.clear();
    }
    return c;
}
inline HBITMAP decode(Cover &c, UINT limit)
{
    valid(c.bytes.size() >= 8 && limit > 0);
    const BYTE *b = c.bytes.data();
    bool png = memcmp(b, "\x89PNG\r\n\x1a\n", 8) == 0;
    valid(png || (b[0] == 255 && b[1] == 216 && b[2] == 255));
    auto wic = create_instance<IWICImagingFactory>(CLSID_WICImagingFactory);
    com_ptr<IWICStream> stream;
    check_hresult(wic->CreateStream(stream.put()));
    check_hresult(stream->InitializeFromMemory(c.bytes.data(), (DWORD)c.bytes.size()));
    auto dec = create_instance<IWICBitmapDecoder>(png ? CLSID_WICPngDecoder : CLSID_WICJpegDecoder);
    check_hresult(dec->Initialize(stream.get(), WICDecodeMetadataCacheOnDemand));
    com_ptr<IWICBitmapFrameDecode> frame;
    check_hresult(dec->GetFrame(0, frame.put()));
    UINT w, h;
    check_hresult(frame->GetSize(&w, &h));
    valid(w && h && w <= 8192 && h <= 8192 && uint64_t(w) * h <= 32000000);
    const double scale = std::min(1., double(std::min(limit, 1600u)) / std::max(w, h));
    w = std::max(1u, UINT(w * scale + .5));
    h = std::max(1u, UINT(h * scale + .5));
    com_ptr<IWICBitmapScaler> scaled;
    check_hresult(wic->CreateBitmapScaler(scaled.put()));
    check_hresult(scaled->Initialize(frame.get(), w, h, WICBitmapInterpolationModeFant));
    com_ptr<IWICFormatConverter> converted;
    check_hresult(wic->CreateFormatConverter(converted.put()));
    check_hresult(converted->Initialize(scaled.get(), GUID_WICPixelFormat32bppPBGRA, WICBitmapDitherTypeNone,
                                        nullptr, 0, WICBitmapPaletteTypeCustom));
    BITMAPINFO bi{};
    auto &hdr = bi.bmiHeader;
    hdr.biSize = sizeof hdr;
    hdr.biWidth = w;
    hdr.biHeight = -LONG(h);
    hdr.biPlanes = 1;
    hdr.biBitCount = 32;
    void *pixels = nullptr;
    HBITMAP result = CreateDIBSection(nullptr, &bi, DIB_RGB_COLORS, &pixels, nullptr, 0);
    if (!result)
        throw std::bad_alloc();
    HRESULT hr = converted->CopyPixels(nullptr, 4 * w, 4 * w * h, (BYTE *)pixels);
    if (FAILED(hr))
    {
        DeleteObject(result);
        check_hresult(hr);
    }
    return result;
}
