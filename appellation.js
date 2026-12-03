'use strict';

// ==========================================
// DANH XƯNG TỰ ĐỘNG THEO TÊN KHÁCH MỜI (APPALLATION)
// ==========================================
// Đọc tên khách từ link (?to=...&role=...), suy luận vai xưng hô
// RÕ RÀNG (chọn đúng "anh" HOẶC "chị", không dùng kiểu "anh/chị")
// rồi đổi toàn bộ cách xưng hô trong trang cho phù hợp.
//
// Ví dụ:
//   ?to=Anh+Khánh        → gọi "anh Khánh", tự xưng "em" / "chúng em"
//   ?to=Chị+Lan          → gọi "chị Lan",  tự xưng "em" / "chúng em"
//   ?to=Anh+Tuấn+&+Chị+Linh → gọi "anh chị Tuấn & Chị Linh",
//                            xưng "vợ chồng em" / "chúng em"
//   ?to=Cô+Hương         → gọi "cô Hương", xưng "cháu" / "chúng cháu"
//   ?to=Chú+Tùng         → gọi "chú Tùng", xưng "cháu" / "chúng cháu"
//   ?to=Bác+Hải          → gọi "bác Hải", xưng "cháu" / "chúng cháu"
//   ?to=Ông+B,+&+Bà+C.   → gọi "cô chú" (cặp lớn tuổi), xưng "chúng cháu"
//   ?to=Em+Nam           → gọi "em Nam", xưng "anh" hoặc "chị" theo giới
//                          (không xác định được → "anh chị" / "chúng mình")
//   ?to=Bạn+Minh         → gọi "bạn Minh", xưng "mình" / "chúng mình"
//   (không có danh xưng) → mặc định gọi "Quý khách", xưng "bạn/chúng mình"

(function initAppellation() {
  const H = window.__weddingHelpers;
  if (!H) return;

  // ---------- 1. Đọc tên khách từ URL ----------
  function readGuestName() {
    try {
      const params = new URLSearchParams(window.location.search);
      let name = String(params.get('to') || params.get('guest') || params.get('name') || '');
      // URLSearchParams đã giải mã URI; chỉ chuẩn hoá dấu gạch thành khoảng trắng.
      name = name.replace(/[-_]+/g, ' ').trim().slice(0, 120);
      const role = String(params.get('role') || '').replace(/[-_]+/g, ' ').trim();
      if (role && name && !name.toLowerCase().startsWith(role.toLowerCase())) {
        name = `${role} ${name}`.trim();
      }
      return name;
    } catch (err) {
      return '';
    }
  }

  function stripDiacritics(text) {
    return String(text)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd').replace(/Đ/g, 'D');
  }

  function cap(text) {
    return String(text || '').charAt(0).toUpperCase() + String(text || '').slice(1);
  }

  // ---------- 2. Bản đồ danh xưng RÕ RÀNG ----------
  // address: cách GỌI khách. self: cách TỰ XƯNG của cô dâu chú rể.
  // Mỗi nhóm chỉ chứa từ rõ ràng (anh / chị / cô / chú / bác ...),
  // không dùng kiểu viết tắc "anh/chị".
  const TITLES = {
    anh:  { group: 'sibling', address: 'anh', self: 'em' },
    chi:  { group: 'sibling', address: 'chị', self: 'em' },
    em:   { group: 'junior',  address: 'em',  self: 'chúng mình' },
    ban:  { group: 'peer',    address: 'bạn', self: 'mình' },
    co:   { group: 'elder',   address: 'cô',  self: 'cháu' },
    chu:  { group: 'elder',   address: 'chú', self: 'cháu' },
    cuu:  { group: 'elder',   address: 'cậu', self: 'cháu' },
    mong: { group: 'elder',   address: 'mợ',  self: 'cháu' },
    duong:{ group: 'elder',   address: 'dượng', self: 'cháu' },
    bac:  { group: 'grand',   address: 'bác', self: 'cháu' },
    cu:   { group: 'grand',   address: 'cụ',  self: 'cháu' },
    ong:  { group: 'grand',   address: 'ông', self: 'cháu' },
    ba:   { group: 'grand',   address: 'bà',  self: 'cháu' }
  };

  const DEFAULT_SINGLE = { address: 'Quý khách', self: 'bạn', group: 'peer' };
  const PEER = TITLES.ban;

  // Nhận diện tiền tố xưng hô ở từ đầu tiên (so khớp không dấu).
  function matchTitle(word) {
    const key = stripDiacritics(word).toLowerCase().replace(/[.,!?:;]+$/g, '');
    return TITLES[key] || null;
  }

  // Kiểm tra tên có phải là cặp đôi (vợ chồng / anh & chị) không.
  function isCoupleName(name, firstTitle) {
    const plain = stripDiacritics(name).toLowerCase();
    // Có dấu &: "Anh Tuấn & Chị Linh", "Anh Tuấn và Chị Linh", "anh&chi"...
    if (/\s*(?:&|\bva\b|\bvà\b)\s*/i.test(plain) && firstTitle) return true;
    // Bắt đầu bằng "vợ chồng", "gia đình", "cặp đôi"...
    if (/^(vo chong|gia dinh|cap doi|hai v c|hai vo chong)\b/i.test(plain)) return true;
    return false;
  }

  // ---------- 3. Phân tích tên khách ----------
  // Trả về:
  //   addressText — cách GỌI khách dùng trong câu ("anh Khánh", "anh chị")
  //   selfText    — cách TỰ XƯNG của Lan & Chung ("em", "chúng em",
  //                 "vợ chồng em", "chúng cháu", ...)
  //   displayText — tên hiển thị đầy đủ ở các khối "Kính mời ..."
  //   nameOnly    — phần tên thật (không chứa danh xưng)
  function parseGuestAppellation(rawName) {
    const clean = String(rawName || '').replace(/\s+/g, ' ').trim();
    if (!clean) {
      return {
        addressText: DEFAULT_SINGLE.address,
        selfText: DEFAULT_SINGLE.self,
        displayText: DEFAULT_SINGLE.address,
        nameOnly: '',
        gender: 'unknown',
        isCouple: false
      };
    }

    const words = clean.split(' ');
    const firstTitle = matchTitle(words[0]);
    const couple = isCoupleName(clean, firstTitle);

    // --- Trường hợp KHÔNG có tiền tố xưng hô ---
    if (!firstTitle) {
      return {
        addressText: PEER.address,   // "bạn"
        selfText: couple ? PEER.self.replace('mình', 'chúng mình') : PEER.self,
        displayText: clean,
        nameOnly: clean,
        gender: 'unknown',
        isCouple: couple
      };
    }

    const rest = words.slice(1).join(' ').trim();
    const nameOnly = rest || clean;
    const group = firstTitle.group;

    // --- Xác định cách GỌI khách (rõ ràng: anh hoặc chị, không lẫn) ---
    let addressText;
    if (couple) {
      // Cặp đôi cùng thế hệ: "anh chị"; cặp lớn tuổi: "cô chú"; cụ ông bà: "ông bà"
      if (group === 'sibling') addressText = 'anh chị';
      else if (group === 'elder') addressText = 'cô chú';
      else if (group === 'grand') addressText = 'ông bà';
      else addressText = `${firstTitle.address} ${nameOnly}`.trim();
    } else {
      addressText = `${firstTitle.address} ${nameOnly}`.trim();
    }

    // --- Xác định cách TỰ XƯNG của cô dâu chú rể ---
    let selfText;
    if (couple) {
      if (group === 'sibling') selfText = 'vợ chồng em';   // hoặc "chúng em"
      else if (group === 'elder') selfText = 'chúng cháu';
      else if (group === 'grand') selfText = 'chúng cháu';
      else selfText = 'chúng mình';
    } else {
      selfText = firstTitle.self; // "em", "cháu", "mình", "chúng mình"
    }

    // --- Tên hiển thị ở khối "Kính mời ..." ---
    // Cặp đôi: "vợ chồng anh Khánh" / "vợ chồng cô Hương"
    let displayText;
    if (couple) {
      displayText = `vợ chồng ${addressText}`;
    } else {
      displayText = clean;
    }

    return {
      addressText,
      selfText,
      displayText,
      nameOnly,
      gender: firstTitle.address === 'anh' || firstTitle.address === 'chú' ? 'male'
        : firstTitle.address === 'chị' || firstTitle.address === 'cô' || firstTitle.address === 'bà' ? 'female'
        : 'unknown',
      isCouple: couple
    };
  }

  // ---------- 4. Đổi xưng hô trong các câu văn có sẵn ----------
  const REPLACEMENTS = [
    // Lời mời hero: "... trân trọng kính mời {bạn}."
    { find: 'trân trọng kính mời bạn', replace: n => `trân trọng kính mời ${n.selfText}` },
    // Cover: "Kính mời Quý khách"
    { find: 'Kính mời Quý khách', replace: n => `Kính mời ${n.addressText}` },
    // Hero 3D: "Thân mời: Quý khách"
    { find: 'Thân mời: Quý khách', replace: n => `Thân mời: ${n.addressText}` },
    // RSVP: "Bạn sẽ đến chung vui?"
    { find: 'Bạn sẽ đến chung vui?', replace: n => `${cap(n.addressText)} sẽ đến chung vui?` },
    { find: 'Bạn sẽ <em>đến chung vui?</em>', replace: n => `${cap(n.addressText)} sẽ <em>đến chung vui?</em>` },
    // RSVP paragraph
    { find: 'Hãy cho chúng mình biết bạn có thể đến chung vui và gửi một lời chúc nhé. Tụi mình rất mong được gặp bạn!',
      replace: n => `Hãy cho ${n.selfText} biết ${n.addressText} có thể đến chung vui và gửi một lời chúc nhé. ${cap(n.selfText)} rất mong được gặp ${n.addressText}!` },
    // RSVP deadline
    { find: 'Vui lòng xác nhận tham dự trước ngày 05/12/2026 để chúng mình thuận tiện sắp xếp chỗ ngồi và chuẩn bị tiệc cưới chu đáo nhất.',
      replace: n => `Vui lòng xác nhận tham dự trước ngày 05/12/2026 để ${n.selfText} thuận tiện sắp xếp chỗ ngồi và chuẩn bị tiệc cưới chu đáo nhất.` },
    // Count
    { find: 'Hẹn gặp bạn vào ngày 12 tháng 12 năm 2026.',
      replace: n => `Hẹn gặp ${n.addressText} vào ngày 12 tháng 12 năm 2026.` },
    // Closing
    { find: 'Cảm ơn bạn đã là một phần trong ngày đặc biệt.',
      replace: n => `Cảm ơn ${n.addressText} đã là một phần trong ngày đặc biệt.` },
    { find: 'Cảm ơn bạn <em>đã là một phần</em> trong ngày đặc biệt.',
      replace: n => `Cảm ơn ${n.addressText} <em>đã là một phần</em> trong ngày đặc biệt.` },
    // Gift
    { find: 'Sự hiện diện của bạn đã là món quà quý giá nhất. Nếu bạn muốn gửi lời chúc mừng từ xa, hãy chạm mở hộp quà dưới đây nhé.',
      replace: n => `Sự hiện diện của ${n.addressText} đã là món quà quý giá nhất. Nếu ${n.addressText} muốn gửi lời chúc mừng từ xa, hãy chạm mở hộp quà dưới đây nhé.` },
    // Love letter
    { find: 'Gửi bạn — người đã ghé qua', replace: n => `Gửi ${n.addressText} — người đã ghé qua` },
    { find: 'Cảm ơn bạn đã dành một khoảnh khắc để mở thiệp và ở lại cùng chúng mình. Giữa hàng triệu người, bạn đã đến — và điều đó khiến ngày vui của Lan & Chung thêm trọn vẹn.',
      replace: n => `Cảm ơn ${n.addressText} đã dành một khoảnh khắc để mở thiệp và ở lại cùng ${n.selfText}. Giữa hàng triệu người, ${n.addressText} đã đến — và điều đó khiến ngày vui của Lan & Chung thêm trọn vẹn.` },
    { find: 'Hẹn gặp bạn vào 12.12.2026 nhé. Cùng nâng ly, cùng cười, cùng lưu giữ một ngày thật đẹp.',
      replace: n => `Hẹn gặp ${n.addressText} vào 12.12.2026 nhé. Cùng nâng ly, cùng cười, cùng lưu giữ một ngày thật đẹp.` },
    { find: 'Với tất cả yêu thương,', replace: () => `Với tất cả yêu thương,` },
    // Wish feed heading
    { find: 'Lời chúc từ khách mời', replace: () => `Lời chúc từ khách mời` },
    { find: 'Những lời yêu thương gửi đến Lan & Chung.', replace: () => `Những lời yêu thương gửi đến Lan & Chung.` }
  ];

  function applyTextReplacements(info) {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        const parent = node.parentElement;
        if (!parent || parent.closest('script, style, [data-appellation-processed]')) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });

    const nodesToProcess = [];
    let current = walker.nextNode();
    while (current) {
      nodesToProcess.push(current);
      current = walker.nextNode();
    }

    nodesToProcess.forEach(node => {
      const original = node.nodeValue;
      let updated = original;
      REPLACEMENTS.forEach(rule => {
        const replacement = rule.replace(info);
        if (updated.includes(rule.find)) {
          updated = updated.split(rule.find).join(replacement);
        }
      });
      if (updated !== original) {
        node.nodeValue = updated;
        node.parentElement?.setAttribute('data-appellation-processed', 'true');
      }
    });

    const guestHeroName = H.$('#guestHeroName');
    if (guestHeroName) {
      guestHeroName.setAttribute('data-appellation-processed', 'true');
    }
  }

  // ---------- 5. Áp vào các vị trí hiển thị tên khách ----------
  function applyGuestNameDisplay(info, guestName) {
    // Cặp đôi: "vợ chồng anh Khánh". Khách đơn: giữ nguyên tên gốc.
    const displayName = guestName ? info.displayText : info.addressText;
    const targets = ['#guestCoverName', '#guestViewerName', '#heroCardGuestName', '#guestHeroName'];
    targets.forEach(id => {
      const el = H.$(id);
      if (el) el.textContent = displayName;
    });
  }

  // ---------- 6. Cập nhật các câu lời chúc động (welcome banner) ----------
  function patchDynamicMessages(info, guestName) {
    const welcomeText = H.$('#welcomeBannerText');
    if (welcomeText) {
      const current = welcomeText.textContent || '';
      const who = guestName ? info.displayText : info.addressText;
      if (current.includes('Chào mừng')) {
        welcomeText.textContent = `Chào mừng ${who} — Lan & Chung rất vui được đón ${info.addressText} 💛`;
      }
    }
  }

  // ---------- 7. Chạy khi trang sẵn sàng ----------
  function run() {
    const guestName = readGuestName();
    const info = parseGuestAppellation(guestName);

    // Lưu vào global để các module khác đọc nếu cần
    window.__weddingAppellation = {
      info,
      guestName,
      self: info.selfText,
      address: info.addressText,
      display: info.displayText,
      nameOnly: info.nameOnly,
      gender: info.gender,
      isCouple: info.isCouple
    };

    applyTextReplacements(info);
    applyGuestNameDisplay(info, guestName);
    patchDynamicMessages(info, guestName);

    // Bắn event để module khác có thể nghe và tự điều chỉnh nếu cần
    document.dispatchEvent(new CustomEvent('wedding:appellationReady', { detail: info }));
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', run, { once: true });
  } else {
    run();
  }
})();
