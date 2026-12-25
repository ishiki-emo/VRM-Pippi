#pragma once
#include <set>
#include <array>
using std::to_wstring;
struct Details
{
    bool rankable = true;
    UINT skinned = 0, basic = 0, slots = 0, pcRank = 0, mobileRank = 0;
    bool ok = false, modern = false, imagesKnown = true, largeImage = false;
    uint64_t triangles = 0, pixels = 0;
    UINT materials = 0, meshes = 0, submeshes = 0, textures = 0, bones = 0, expressions = 0;
    wstring user = L"要確認", commercial = L"要確認", redistribution = L"要確認";
    wstring size, tri, resolution, summary, warning;
    std::array<wstring, 4> shape, texture;
};
// Same five estimates as VRM Pippi v0.2.0 vrchat.mjs.
inline UINT predictRank(const Details &d, bool mobile)
{
    constexpr UINT pc[][4] = {
        {32000, 70000, 70000, 70000}, {4, 8, 16, 32}, {1, 2, 8, 16}, {4, 8, 16, 24}, {75, 150, 256, 400}};
    constexpr UINT phone[][4] = {
        {7500, 10000, 15000, 20000}, {1, 1, 2, 4}, {1, 1, 2, 2}, {1, 1, 2, 2}, {75, 90, 150, 150}};
    const uint64_t values[] = {d.triangles, d.slots, d.skinned, d.basic, d.bones};
    UINT rank = 0;
    for (UINT i = 0; i < 5; i++)
        while (rank < 4 && values[i] > (mobile ? phone : pc)[i][rank])
            ++rank;
    return rank;
}
inline wstring grouped(uint64_t n)
{
    auto s = to_wstring(n);
    for (int i = int(s.size()) - 3; i > 0; i -= 3)
        s.insert(i, L",");
    return s;
}
inline wstring decimal(uint64_t n, UINT scale)
{
    auto v = (n + scale / 20) / (scale / 10);
    return to_wstring(v / 10) + L"." + to_wstring(v % 10);
}
inline void permissions(Details &d, JsonObject const &meta)
{
    auto user = meta.GetNamedString(d.modern ? L"avatarPermission" : L"allowedUserName", L"");
    if (user == L"onlyAuthor" || user == L"OnlyAuthor")
        d.user = L"作者のみ";
    if (user == L"onlySeparatelyLicensedPerson" || user == L"ExplicitlyLicensedPerson")
        d.user = L"個別許諾者";
    if (user == L"everyone" || user == L"Everyone")
        d.user = L"誰でも";
    if (d.modern)
    {
        auto money = meta.GetNamedString(L"commercialUsage", L"");
        if (money == L"personalNonProfit")
            d.commercial = L"個人・非営利のみ";
        if (money == L"personalProfit")
            d.commercial = L"個人の営利可";
        if (money == L"corporation")
            d.commercial = L"法人も可";
        if (meta.HasKey(L"allowRedistribution"))
            d.redistribution = meta.GetNamedBoolean(L"allowRedistribution") ? L"可" : L"不可";
    }
    else
    {
        auto money = meta.GetNamedString(L"commercialUssageName", L"");
        if (money == L"Allow")
            d.commercial = L"可";
        if (money == L"Disallow")
            d.commercial = L"不可";
        auto license = meta.GetNamedString(L"licenseName", L"");
        if (license == L"Redistribution_Prohibited")
            d.redistribution = L"不可";
        else if (license.starts_with(L"CC"))
            d.redistribution = label(license);
    }
}
inline void imageSize(IStream *s, ULONGLONG start, UINT len, Details &d, UINT &reads)
{
    valid(reads > 0);
    --reads;
    valid(len >= 8);
    BYTE buf[24]{};
    readAt(s, start, buf, std::min(24u, len));
    UINT w = 0, h = 0;
    if (len >= 24 && !memcmp(buf, "\x89PNG\r\n\x1a\n", 8) && !memcmp(buf + 12, "IHDR", 4))
    {
        for (int i = 0; i < 4; i++)
        {
            w = w * 256 + buf[16 + i];
            h = h * 256 + buf[20 + i];
        }
    }
    else if (buf[0] == 255 && buf[1] == 216)
    {
        UINT p = 2;
        for (int i = 0; i < 64 && len - p >= 4; i++)
        {
            valid(reads > 0);
            --reads;
            readAt(s, start + p, buf, std::min(9u, len - p));
            valid(buf[0] == 255);
            if (buf[1] == 255)
            {
                p++;
                continue;
            }
            UINT n = 256 * buf[2] + buf[3];
            valid(n >= 2 && n <= len - p - 2 && buf[1] != 218 && buf[1] != 217);
            if (buf[1] >= 192 && buf[1] <= 207 && buf[1] != 196 && buf[1] != 200 && buf[1] != 204)
            {
                valid(n >= 8);
                h = 256 * buf[5] + buf[6];
                w = 256 * buf[7] + buf[8];
                break;
            }
            p += 2 + n;
        }
    }
    valid(w && h && w <= 100000 && h <= 100000);
    d.largeImage |= std::max(w, h) > 8192;
    d.pixels += uint64_t(w) * h;
}
// https://help.cluster.mu/hc/ja/articles/360029465811  2026-12-23
inline void estimate(Details &d, UINT bytes, UINT nodes)
{
    constexpr UINT limits[] = {80000, 64000, 32000, 32000}, megapixels[] = {12, 4, 4, 2};
    const wchar_t *headings[] = {L"最高で形状維持の見込み", L"高以上で形状維持の見込み", L"",
                                 L"低でも形状維持の見込み"};
    d.summary = d.modern ? L"三角形数の上限を超過" : L"最高でも形状削減の見込み";
    for (int i = 0; i < 4; i++)
    {
        bool fits = d.triangles <= (d.modern ? 72000 : limits[i]);
        d.shape[i] = fits ? L"維持" : d.modern ? L"超過" : L"削減";
        if (fits)
            d.summary = headings[i];
        d.texture[i] = !d.imagesKnown ? L"不明" : d.pixels <= megapixels[i] * 1000000u ? L"範囲内" : L"縮小";
    }
    if (bytes > 100000000)
        d.warning = L"容量を確認（上限100 MB）";
    else if (d.modern)
    {
        if (d.materials > 25)
            d.warning = L"マテリアル数が25を超過";
        else if (d.submeshes > 25)
            d.warning = L"サブメッシュ数が25を超過";
        else if (nodes > 1000)
            d.warning = L"ノード数が1,000を超過";
        else if (d.largeImage)
            d.warning = L"画像の長辺が8,192 pxを超過";
    }
    else if (d.materials > 100)
        d.warning = L"マテリアル統合の可能性あり";
}
inline void inspect(Details &d, IStream *s, JsonObject const &doc, JsonObject const &vr, UINT len, UINT bytes)
{
    auto meshes = doc.GetNamedArray(L"meshes"), acc = doc.GetNamedArray(L"accessors"),
         nodes = doc.GetNamedArray(L"nodes");
    valid(meshes.Size() <= 8192 && nodes.Size() <= 65536);
    std::set<UINT> mats, joints, tex, images;
    std::vector<UINT> uses(meshes.Size()), withSkin(meshes.Size()), pending;
    std::vector<bool> visited(nodes.Size());
    std::set<UINT> activeSkins;
    auto enqueue = [&](JsonArray const &children) {
        if (!children)
            return;
        for (auto item : children)
        {
            auto n = item.GetNumber();
            valid(n >= 0 && n < nodes.Size() && floor(n) == n);
            if (!visited[UINT(n)])
            {
                visited[UINT(n)] = true;
                pending.push_back(UINT(n));
            }
        }
    };
    enqueue(doc.GetNamedArray(L"scenes").GetObjectAt(indexOf(doc, L"scene", 0)).GetNamedArray(L"nodes"));
    while (!pending.empty())
    {
        auto o = nodes.GetObjectAt(pending.back());
        pending.pop_back();
        enqueue(o.GetNamedArray(L"children", nullptr));
        if (!o.HasKey(L"mesh"))
            continue;
        auto ext = o.GetNamedObject(L"extensions", nullptr);
        if (ext && ext.HasKey(L"EXT_mesh_gpu_instancing"))
            d.rankable = false;
        UINT m = indexOf(o, L"mesh");
        uses.at(m)++;
        if (o.HasKey(L"skin"))
        {
            withSkin.at(m)++;
            activeSkins.insert(indexOf(o, L"skin"));
        }
    }
    for (UINT i = 0; i < meshes.Size(); i++)
    {
        if (!uses[i])
            continue;
        d.meshes++;
        bool morph = false;
        for (auto p : meshes.GetObjectAt(i).GetNamedArray(L"primitives"))
        {
            auto o = p.GetObject();
            UINT mode = indexOf(o, L"mode", 4);
            if (mode < 4)
            {
                d.rankable = false;
                continue;
            }
            auto targets = o.GetNamedArray(L"targets", nullptr);
            if (targets && targets.Size())
                morph = true;
            d.slots += uses[i];
            valid(mode <= 6 && ++d.submeshes <= 65536);
            UINT a = o.HasKey(L"indices") ? indexOf(o, L"indices")
                                          : indexOf(o.GetNamedObject(L"attributes"), L"POSITION");
            UINT n = indexOf(acc.GetObjectAt(a), L"count");
            valid(n >= 3 && n <= 100000000);
            d.triangles += uint64_t(uses[i]) * (mode == 4 ? n / 3 : n - 2);
            if (o.HasKey(L"material"))
                mats.insert(indexOf(o, L"material"));
        }
        d.skinned += morph ? uses[i] : withSkin[i];
        d.basic += morph ? 0 : uses[i] - withSkin[i];
    }
    valid(d.triangles > 0 && mats.size() <= 4096);
    d.materials = UINT(mats.size());
    auto skins = doc.GetNamedArray(L"skins", nullptr);
    valid(activeSkins.empty() || bool(skins));
    for (UINT id : activeSkins)
        for (auto j : skins.GetObjectAt(id).GetNamedArray(L"joints"))
        {
            auto n = j.GetNumber();
            valid(n >= 0 && n < nodes.Size() && floor(n) == n);
            joints.insert(UINT(n));
        }
    d.bones = UINT(joints.size());
    d.pcRank = predictRank(d, false);
    d.mobileRank = predictRank(d, true);
    if (d.modern)
    {
        auto ex = vr.GetNamedObject(L"expressions", nullptr);
        if (ex)
            for (auto key : {L"preset", L"custom"})
            {
                auto g = ex.GetNamedObject(key, nullptr);
                if (g)
                    d.expressions += g.Size();
            }
    }
    else
    {
        auto ex = vr.GetNamedObject(L"blendShapeMaster", nullptr);
        if (ex)
        {
            auto groups = ex.GetNamedArray(L"blendShapeGroups", nullptr);
            if (groups)
                d.expressions = groups.Size();
        }
    }
    try
    {
        auto scan = [&](JsonObject const &m) {
            if (m)
                for (auto pair : m)
                    if (pair.Key().ends_with(L"Texture") && pair.Value().ValueType() == JsonValueType::Object)
                        tex.insert(indexOf(pair.Value().GetObject(), L"index"));
        };
        auto props = vr.GetNamedArray(L"materialProperties", nullptr);
        auto materials = doc.GetNamedArray(L"materials", nullptr);
        for (auto id : mats)
        {
            valid(bool(materials));
            auto m = materials.GetObjectAt(id);
            scan(m);
            scan(m.GetNamedObject(L"pbrMetallicRoughness", nullptr));
            auto ext = m.GetNamedObject(L"extensions", nullptr);
            if (ext)
                for (auto pair : ext)
                    scan(pair.Value().GetObject());
            if (props && id < props.Size())
            {
                auto slots = props.GetObjectAt(id).GetNamedObject(L"textureProperties", nullptr);
                if (slots)
                    for (auto pair : slots)
                    {
                        double n = pair.Value().GetNumber();
                        if (n >= 0)
                        {
                            valid(n <= 65535 && n == floor(n));
                            tex.insert(UINT(n));
                        }
                    }
            }
        }
        for (auto id : tex)
            images.insert(indexOf(doc.GetNamedArray(L"textures").GetObjectAt(id), L"source"));
        d.textures = UINT(images.size());
        valid(images.size() <= 256);
        DWORD bin[2];
        readAt(s, 20 + len, bin, 8);
        valid(bin[1] == 0x004e4942 && bin[0] <= bytes - 28 - len);
        UINT reads = 512;
        for (auto id : images)
        {
            auto img = doc.GetNamedArray(L"images").GetObjectAt(id);
            auto v = doc.GetNamedArray(L"bufferViews").GetObjectAt(indexOf(img, L"bufferView"));
            UINT off = indexOf(v, L"byteOffset", 0), size = indexOf(v, L"byteLength");
            valid(indexOf(v, L"buffer", 0) == 0 && off <= bin[0] && size <= bin[0] - off);
            imageSize(s, 28ull + len + off, size, d, reads);
        }
    }
    catch (...)
    {
        d.imagesKnown = false;
    }
    d.tri = grouped(d.triangles);
    d.size = decimal(bytes, 1048576) + L" MB";
    d.resolution = d.imagesKnown ? decimal(d.pixels, 1000000) + L" Mpx" : L"不明";
    estimate(d, bytes, nodes.Size());
    d.ok = true;
}
