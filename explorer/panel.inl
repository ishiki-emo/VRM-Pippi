int offset = 0, extent = 0, wheel = 0;
void scroll(int pos)
{
    int next = std::clamp(pos, 0, extent);
    if (next == offset)
        return;
    offset = next;
    SetScrollPos(child, SB_VERT, offset, TRUE);
    InvalidateRect(child, nullptr, FALSE);
}
void paint(HDC dc) noexcept
{
    int state = SaveDC(dc);
    if (!state)
        return;
    try
    {
        render(dc);
    }
    catch (...)
    {
    }
    RestoreDC(dc, state);
}
void render(HDC dc)
{
    int dp = GetDpiForWindow(child);
    auto px = [=](int n) { return MulDiv(n, dp, 96); };
    RECT r{};
    GetClientRect(child, &r);
    int h = r.bottom;
    if (!dp || h < 1)
        return;
    auto &d = cover.info;
    int area = cover.bytes.empty() ? 38 : std::clamp(MulDiv(h, 96, dp) - 680, 128, 280);
    bool narrow = r.right < px(292);
    int content = 0;
    for (int pass = 0; pass < 2; ++pass)
    {
        narrow = r.right < px(292);
        int rankHeight = d.rankable ? 31 + 50 + (narrow ? 42 : 21) + (d.mobileRank >= 3 ? 21 : 0) + 27 : 57;
        content = area + 55 +
                  (d.ok ? (narrow ? 186 : 123) + 206 + (d.warning.empty() ? 0 : 22) + rankHeight : 34) + 134;
        SCROLLINFO si{sizeof(si), SIF_RANGE | SIF_PAGE | SIF_POS, 0, px(content) - 1, UINT(h), offset};
        extent = std::max(0, px(content) - h);
        si.nPos = offset = std::min(offset, extent);
        SetScrollInfo(child, SB_VERT, &si, TRUE);
        GetClientRect(child, &r);
    }
    int w = r.right;
    if (w < px(42))
        return;
    bool dark = GetRValue(bg) + GetGValue(bg) + GetBValue(bg) < 380;
    auto blend = [&](COLORREF a, int amount) {
        auto mix = [&](int x, int y) { return (x * amount + y * (100 - amount)) / 100; };
        return RGB(mix(GetRValue(a), GetRValue(bg)), mix(GetGValue(a), GetGValue(bg)),
                   mix(GetBValue(a), GetBValue(bg)));
    };
    COLORREF subtle = blend(fg, 74), rule = blend(fg, 14);
    COLORREF accent = dark ? RGB(188, 172, 255) : RGB(88, 59, 185);
    COLORREF good = dark ? RGB(100, 230, 195) : RGB(0, 115, 88);
    COLORREF caution = dark ? RGB(255, 193, 121) : RGB(164, 76, 6);
    auto fill = [&](int x, int y, int right, int bottom, COLORREF color) {
        RECT box{x, y, right, bottom};
        SetDCBrushColor(dc, color);
        FillRect(dc, &box, (HBRUSH)GetStockObject(DC_BRUSH));
    };
    fill(0, 0, w, h, bg);
    SetViewportOrgEx(dc, 0, -offset, nullptr);
    SetBkMode(dc, TRANSPARENT);
    int pad = px(w < px(252) ? 9 : 15), right = w - pad, inner = right - pad;
    auto text = [&](wstring const &s, int left, int y, int end, int height, int size, COLORREF color,
                    int align = DT_LEFT, bool bold = false) {
        if (px(y + height) < offset || px(y) > offset + h || end <= left)
            return;
        HFONT font = CreateFontW(-px(size), 0, 0, 0, bold ? FW_BOLD : FW_NORMAL, 0, 0, 0, DEFAULT_CHARSET, 0,
                                 0, CLEARTYPE_QUALITY, 0, L"Yu Gothic UI");
        auto old = SelectObject(dc, font);
        RECT box{left, px(y), end, px(y + height)};
        ::SetTextColor(dc, color);
        DrawTextW(dc, s.c_str(), -1, &box,
                  DT_SINGLELINE | DT_VCENTER | DT_END_ELLIPSIS | DT_NOPREFIX | align);
        SelectObject(dc, old);
        DeleteObject(font);
    };
    int side = std::min({1600, inner, px(area - 16)});
    // Reuse the bitmap on shrink and round growth to avoid decoding every pixel of a resize.
    if (!cover.bytes.empty() && side > 0 && renderedSize < UINT(side))
    {
        try
        {
            const UINT bucket = std::min(1600u, (UINT(side) + 127u) & ~127u);
            HBITMAP next = decode(cover, bucket);
            if (pic)
                DeleteObject(pic);
            pic = next;
            renderedSize = bucket;
        }
        catch (...)
        {
            cover.bytes.clear();
        }
    }
    if (pic && side > 0 && offset < px(area))
    {
        BITMAP b{};
        GetObjectW(pic, sizeof b, &b);
        double k = double(side) / std::max(b.bmWidth, b.bmHeight);
        int dx = int(b.bmWidth * k), dy = int(b.bmHeight * k);
        HDC mem = CreateCompatibleDC(dc);
        auto old = SelectObject(mem, pic);
        AlphaBlend(dc, (w - dx) / 2, (px(area) - dy) / 2, dx, dy, mem, 0, 0, b.bmWidth, b.bmHeight,
                   {AC_SRC_OVER, 0, 255, AC_SRC_ALPHA});
        SelectObject(mem, old);
        DeleteDC(mem);
    }
    else if (!pic)
        text(L"サムネイルなし", pad, 0, right, area, 12, subtle, DT_CENTER);
    int y = area;
    text(cover.title, pad, y, right - px(70), 26, 16, fg, DT_LEFT, true);
    text(cover.version, right - px(70), y, right, 26, 12, accent, DT_RIGHT, true);
    text(cover.author, pad, y + 25, right - px(76), 22, 12, subtle);
    text(d.size, right - px(76), y + 25, right, 22, 12, subtle, DT_RIGHT);
    y += 55;
    auto title = [&](wstring const &name) {
        fill(pad, px(y), right, px(y) + 1, rule);
        text(name, pad, y + 4, right, 26, 13, accent, DT_LEFT, true);
        y += 31;
    };
    auto pair = [&](int l, int end, wstring const &key, wstring const &val) {
        int split = l + std::min(px(82), (end - l) * 55 / 100);
        text(key, l, y, split, 21, 12, subtle);
        text(val, split, y, end, 21, 12, fg, DT_RIGHT, true);
    };
    if (d.ok)
    {
        title(L"モデル情報");
        auto row = [&](wstring a, wstring b, wstring c, wstring e) {
            if (narrow)
            {
                pair(pad, right, a, b);
                y += 21;
                pair(pad, right, c, e);
            }
            else
            {
                pair(pad, w / 2 - px(9), a, b);
                pair(w / 2 + px(9), right, c, e);
            }
            y += 21;
        };
        row(L"三角形", d.tri, L"マテリアル", to_wstring(d.materials));
        row(L"メッシュ", to_wstring(d.meshes), L"ボーン", to_wstring(d.bones));
        row(L"表情", to_wstring(d.expressions), L"テクスチャ",
            d.imagesKnown ? to_wstring(d.textures) : L"不明");
        pair(pad, right, L"画像合計", d.resolution);
        y += 29;
        title(L"VRChat  ランク予想");
        if (d.rankable)
        {
            auto badge = [&](int left, int end, const wchar_t *platform, UINT rank) {
                const wchar_t *ranks[] = {L"Excellent", L"Good", L"Medium", L"Poor", L"Very Poor"};
                COLORREF color = rank < 2   ? good
                                 : rank < 4 ? caution
                                 : dark     ? RGB(255, 145, 170)
                                            : RGB(181, 35, 71);
                fill(left, px(y), end, px(y + 44), blend(color, 9));
                text(platform, left, y + 1, end, 19, 11, subtle, DT_CENTER);
                text(ranks[rank], left, y + 18, end, 23, 13, color, DT_CENTER, true);
            };
            badge(pad, w / 2 - px(3), L"PC", d.pcRank);
            badge(w / 2 + px(3), right, L"モバイル / Quest", d.mobileRank);
            y += 50;
            row(L"素材スロット", grouped(d.slots), L"スキン付き", to_wstring(d.skinned));
            if (d.mobileRank >= 3)
            {
                text(L"Quest の初期設定では非表示の見込み", pad, y, right, 21, 11, caution);
                y += 21;
            }
            text(L"5項目の非公式な目安 ・ 2026/12/23", pad, y, right, 19, 11, subtle);
            y += 27;
        }
        else
        {
            text(L"このモデルは推定できません", pad, y, right, 20, 12, subtle);
            y += 26;
        }
        title(L"cluster  表示目安");
        text(d.summary, pad, y, right, 22, 13, fg, DT_LEFT, true);
        y += 23;
        if (!d.warning.empty())
        {
            text(d.warning, pad, y, right, 22, 12, caution);
            y += 22;
        }
        auto columns = [&](wstring a, wstring b, wstring c, bool head) {
            int x = pad + inner * 24 / 100, z = pad + inner * 57 / 100;
            text(a, pad, y, x, 21, 12, subtle, DT_CENTER);
            text(b, x, y, z, 21, 12, head ? subtle : b == L"維持" ? good : caution, DT_CENTER, !head);
            text(c, z, y, right, 21, 12, head ? subtle : c == L"範囲内" ? good : caution, DT_CENTER, !head);
            y += 21;
        };
        fill(pad, px(y), right, px(y + 21), blend(accent, 10));
        columns(L"画質", L"形状", L"テクスチャ", true);
        const wchar_t *grades[] = {L"最高", L"高", L"中", L"低"};
        for (int i = 0; i < 4; i++)
            columns(grades[i], d.shape[i], d.texture[i], false);
        text(d.modern ? L"画質による形状削減なし" : L"中・低では揺れもの停止", pad, y + 3, right, 18, 11,
             subtle);
        text(L"非公式の目安 ・ 2026/12/23 時点", pad, y + 21, right, 18, 11, subtle);
        y += 47;
    }
    else
    {
        text(L"モデル情報を取得できません", pad, y, right, 32, 12, subtle);
        y += 34;
    }
    title(L"利用条件  /  VRM 内の記載");
    pair(pad, right, L"使用者", d.user);
    y += 22;
    pair(pad, right, L"商用利用", d.commercial);
    y += 22;
    pair(pad, right, L"再配布", d.redistribution);
    y += 26;
    text(L"配布元の規約もご確認ください", pad, y, right, 20, 11, subtle);
}
