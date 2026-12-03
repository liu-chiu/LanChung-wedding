'use strict';

// ==========================================
// DANH XƯNG TỰ ĐỘNG THEO TÊN KHÁCH MỜI (APPALLATION)
// ==========================================
// Đọc tên khách từ link (?to=...&role=...), suy luận vai xưng hô
// RÕ RÀNG (chọn đúng "anh" HOẶC "chị", không dùng "anh/chị"),
// rồi đổi toàn bộ cách xưng hô trong trang cho phù hợp.
//
// Ví dụ (lời xưng LUÔN ở ngôi số nhiều — đại diện cho cả hai người):
//   ?to=bác Tuấn và gia đình  → gọi "bác Tuấn", tự xưng "chúng cháu"
//   ?to=Anh+Khánh             → gọi "anh Khánh", tự xưng "chúng em"
//   ?to=Chị+Lan               → gọi "chị Lan",  tự xưng "chúng em"
//   ?to=Anh+Tuấn+&+Chị+Linh   → gọi "anh chị Tuấn & Chị Linh", xưng "vợ chồng em"
//   ?to=Cô+Hương              → gọi "cô Hương", xưng "chúng cháu"
//   ?to=Cô+Hương+&+gia+đình   → gọi "cô Hương và gia đình", xưng "chúng cháu"
//   ?to=Bạn+Minh              → gọi "bạn Minh", xưng "chúng mình"
//   ?to=Em+Nam                → gọi "em Nam", xưng "chúng mình"
//   (không có danh xưng)      → gọi "Quý khách", xưng "chúng mình"

(function initAppellation() {
  const H = window.__weddingHelpers;
  if (!H) return;

  // ---------- 1. Đọc tên khách từ URL ----------
  function readGuestName() {
    try {
      const params = new URLSearchParams(window.location.search);
      let name = String(params.get('to') || params.get('guest') || params.get('name') || '');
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
  // address: cách GỌI khách (1 từ, rõ ràng). self: cách TỰ XƯNG của Lan & Chung.
  // LƯU Ý: selfText luôn ở ngôi NHIEU (chúng em / chúng mình / chúng cháu)
  // vì lời xưng đại diện cho CẢ HAI người — cô dâu và chú rể.
  const TITLES = {
    anh:   { group: 'sibling', address: 'anh',   self: 'chúng em' },
    chi:   { group: 'sibling', address: 'chị',   self: 'chúng em' },
    em:    { group: 'junior',  address: 'em',    self: 'chúng mình' },
    ban:   { group: 'peer',    address: 'bạn',   self: 'chúng mình' },
    co:    { group: 'elder',   address: 'cô',    self: 'chúng cháu' },
    chu:   { group: 'elder',   address: 'chú',   self: 'chúng cháu' },
    cuu:   { group: 'elder',   address: 'cậu',   self: 'chúng cháu' },
    mong:  { group: 'elder',   address: 'mợ',    self: 'chúng cháu' },
    duong: { group: 'elder',   address: 'dượng', self: 'chúng cháu' },
    bac:   { group: 'grand',   address: 'bác',   self: 'chúng cháu' },
    cu:    { group: 'grand',   address: 'cụ',    self: 'chúng cháu' },
    ong:   { group: 'grand',   address: 'ông',   self: 'chúng cháu' },
    ba:    { group: 'grand',   address: 'bà',    self: 'chúng cháu' }
  };

  const DEFAULT_INFO = {
    addressText: 'Quý khách',
    selfText: 'chúng mình',
    displayText: 'Quý khách',
    nameOnly: '',
    isCouple: false,
    hasFamily: false
  };

  function matchTitle(word) {
    const key = stripDiacritics(word).toLowerCase().replace(/[.,!?:;]+$/g, '');
    return TITLES[key] || null;
  }

  // ---------- 3. Phân tích tên khách ----------
  // GIA ĐÌNH ("và gia đình", "& mx", "& family", "& bạn bè", "& ng dat"...)
  // → khách đi cùng người nhà: giữ nguyên tên hiển thị, xưng ngôi NHIEU.
  // CẶP ĐÔI ("Anh A & Chị B") → xưng "vợ chồng em" / "chúng em".
  function parseGuestAppellation(rawName) {
    const clean = String(rawName || '').replace(/\s+/g, ' ').trim();
    if (!clean) return { ...DEFAULT_INFO };

    const words = clean.split(' ');
    const firstTitle = matchTitle(words[0]);
    const plain = stripDiacritics(clean).toLowerCase();

    const familyMatch = /\s*(?:&|\bva\b|\bvà\b)\s*(gia dinh|mx|matx|family|ban be|ng dat|nguoi that|ho|couple? friend|ban)\b/i.test(plain);
    const coupleMatch = !familyMatch && /\s*(?:&|\bva\b|\bvà\b)\s*\S/i.test(plain) && !!firstTitle;

    // --- KHÔNG có tiền tố xưng hô ---
    if (!firstTitle) {
      if (familyMatch) {
        return { ...DEFAULT_INFO, addressText: 'các bạn', selfText: 'chúng mình', displayText: clean, nameOnly: clean, hasFamily: true };
      }
      if (coupleMatch) {
        return { ...DEFAULT_INFO, addressText: 'các bạn', selfText: 'chúng mình', displayText: clean, nameOnly: clean, isCouple: true };
      }
      return { ...DEFAULT_INFO, displayText: clean, nameOnly: clean };
    }

    const rest = words.slice(1).join(' ').trim();
    const nameOnly = rest || clean;
    const group = firstTitle.group;
    const title = firstTitle.address;

    // --- Cách GỌI khách (rõ ràng, không dùng dạng "anh/chị") ---
    let addressText;
    if (familyMatch) {
      // Giữ nguyên danh xưng + tên chính: "bác Tuấn", "cô Hương và gia đình"
      addressText = `${title} ${nameOnly}`;
    } else if (coupleMatch) {
      if (group === 'sibling') addressText = `anh chị ${nameOnly}`;
      else if (group === 'elder') addressText = `cô chú ${nameOnly}`;
      else if (group === 'grand') addressText = `${title} ${nameOnly}`;
      else addressText = `${title} ${nameOnly}`;
    } else {
      addressText = `${title} ${nameOnly}`.trim();
    }

    // --- Cách TỰ XƯNG của Lan & Chung ---
    let selfText;
    if (familyMatch) {
      selfText = group === 'sibling' ? 'chúng em'
        : (group === 'elder' || group === 'grand') ? 'chúng cháu'
        : 'chúng mình';
    } else if (coupleMatch) {
      selfText = group === 'sibling' ? 'vợ chồng em'
        : (group === 'elder' || group === 'grand') ? 'chúng cháu'
        : 'chúng mình';
    } else {
      selfText = firstTitle.self;
    }

    // --- Tên hiển thị ở các khối "Kính mời ..." ---
    let displayText;
    if (familyMatch) {
      displayText = clean;                       // "bác Tuấn và gia đình" giữ nguyên
    } else if (coupleMatch && group === 'sibling') {
      displayText = `vợ chồng ${nameOnly}`;
    } else {
      displayText = clean;
    }

    return {
      addressText,
      selfText,
      displayText,
      nameOnly,
      isCouple: coupleMatch,
      hasFamily: familyMatch
    };
  }

  // ---------- 4. Đổi xưng hô trong các câu văn có sẵn ----------
  const REPLACEMENTS = [
    // Lời mời hero: "... trân trọng kính mời {bạn}."
    { find: 'trân trọng kính mời bạn', replace: n => `trân trọng kính mời ${n.selfText}` },
    // Hero câu tĩnh phía sau tên khách: "cùng chúng mình nhé."
    { find: 'cùng chúng mình nhé.', replace: n => `cùng ${n.selfText} nhé.` },
    // Hero câu tĩnh: "Hãy đến chung vui và lưu giữ những khoảnh khắc đáng nhớ cùng chúng mình nhé."
    { find: 'Hãy đến chung vui và lưu giữ những khoảnh khắc đáng nhớ cùng chúng mình nhé.',
      replace: n => `Hãy đến chung vui và lưu giữ những khoảnh khắc đáng nhớ cùng ${n.selfText} nhé.` },
    // Cover: "Kính mời Quý khách"
    { find: 'Kính mời Quý khách', replace: n => `Kính mời ${n.addressText}` },
    // Hero 3D: "Thân mời: Quý khách"
    { find: 'Thân mời: Quý khách', replace: n => `Thân mời: ${n.addressText}` },
    // RSVP: "Bạn sẽ đến chung vui?"
    { find: 'Bạn sẽ đến chung vui?', replace: n => `${cap(n.addressText)} sẽ đến chung vui?` },
    { find: 'Bạn sẽ <em>đến chung vui?</em>', replace: n => `${cap(n.addressText)} sẽ <em>đến chung vui?</em>` },
    // RSVP paragraph
    {
      find: 'Hãy cho chúng mình biết bạn có thể đến chung vui và gửi một lời chúc nhé. Tụi mình rất mong được gặp bạn!',
      replace: n => `Hãy cho ${n.selfText} biết ${n.addressText} có thể đến chung vui và gửi một lời chúc nhé. ${cap(n.selfText)} rất mong được gặp ${n.addressText}!`
    },
    // RSVP deadline
    {
      find: 'Vui lòng xác nhận tham dự trước ngày 05/12/2026 để chúng mình thuận tiện sắp xếp chỗ ngồi và chuẩn bị tiệc cưới chu đáo nhất.',
      replace: n => `Vui lòng xác nhận tham dự trước ngày 05/12/2026 để ${n.selfText} thuận tiện sắp xếp chỗ ngồi và chuẩn bị tiệc cưới chu đáo nhất.`
    },
    // Count
    {
      find: 'Hẹn gặp bạn vào ngày 12 tháng 12 năm 2026.',
      replace: n => `Hẹn gặp ${n.addressText} vào ngày 12 tháng 12 năm 2026.`
    },
    // Closing
    {
      find: 'Cảm ơn bạn đã là một phần trong ngày đặc biệt.',
      replace: n => `Cảm ơn ${n.addressText} đã là một phần trong ngày đặc biệt.`
    },
    {
      find: 'Cảm ơn bạn <em>đã là một phần</em> trong ngày đặc biệt.',
      replace: n => `Cảm ơn ${n.addressText} <em>đã là một phần</em> trong ngày đặc biệt.`
    },
    // Gift
    {
      find: 'Sự hiện diện của bạn đã là món quà quý giá nhất. Nếu bạn muốn gửi lời chúc mừng từ xa, hãy chạm mở hộp quà dưới đây nhé.',
      replace: n => `Sự hiện diện của ${n.addressText} đã là món quà quý giá nhất. Nếu ${n.addressText} muốn gửi lời chúc mừng từ xa, hãy chạm mở hộp quà dưới đây nhé.`
    },
    // Love letter
    { find: 'Gửi bạn — người đã ghé qua', replace: n => `Gửi ${n.addressText} — người đã ghé qua` },
    {
      find: 'Cảm ơn bạn đã dành một khoảnh khắc để mở thiệp và ở lại cùng chúng mình. Giữa hàng triệu người, bạn đã đến — và điều đó khiến ngày vui của Lan & Chung thêm trọn vẹn.',
      replace: n => `Cảm ơn ${n.addressText} đã dành một khoảnh khắc để mở thiệp và ở lại cùng ${n.selfText}. Giữa hàng triệu người, ${n.addressText} đã đến — và điều đó khiến ngày vui của Lan & Chung thêm trọn vẹn.`
    },
    {
      find: 'Hẹn gặp bạn vào 12.12.2026 nhé. Cùng nâng ly, cùng cười, cùng lưu giữ một ngày thật đẹp.',
      replace: n => `Hẹn gặp ${n.addressText} vào 12.12.2026 nhé. Cùng nâng ly, cùng cười, cùng lưu giữ một ngày thật đẹp.`
    },
    // Story câu tĩnh: "chúng mình đã chọn ở lại bên nhau."
    {
      find: 'chúng mình đã chọn ở lại bên nhau.',
      replace: n => `${n.selfText} đã chọn ở lại bên nhau.`
    },
    // Timeline 03: "chúng mình chọn nắm tay nhau đi hết chặng đường phía trước."
    {
      find: 'chúng mình chọn nắm tay nhau đi hết chặng đường phía trước.',
      replace: n => `${n.selfText} chọn nắm tay nhau đi hết chặng đường phía trước.`
    },
    // Timeline 02: "chúng mình dần tìm thấy sự đồng điệu. Từ tình bạn, chúng mình trở thành người thương, cùng sẻ chia, trưởng thành và trở thành một phần trong cuộc sống của nhau."
    {
      find: 'chúng mình dần tìm thấy sự đồng điệu.',
      replace: n => `${n.selfText} dần tìm thấy sự đồng điệu.`
    }
  ];

  // Câu động từ backend.js (RSVP state)
  const EXTRA_SWAPS = [
    { find: 'Cảm ơn bạn đã ghé thăm!', replace: n => `Cảm ơn ${n.addressText} đã ghé thăm!` },
    { find: 'Biểu mẫu chưa sẵn sàng. Bạn vui lòng thử lại sau hoặc nhắn trực tiếp cho Chúng mình nhé.',
      replace: n => `Biểu mẫu chưa sẵn sàng. ${cap(n.addressText)} vui lòng thử lại sau hoặc nhắn trực tiếp cho ${cap(n.selfText)} nhé.` },
    { find: 'Biểu mẫu đang gặp chút trục trặc. Bạn vui lòng thử lại sau hoặc nhắn trực tiếp cho Chúng mình nhé.',
      replace: n => `Biểu mẫu đang gặp chút trục trặc. ${cap(n.addressText)} vui lòng thử lại sau hoặc nhắn trực tiếp cho ${cap(n.selfText)} nhé.` },
    { find: 'Không kết nối được với biểu mẫu. Bạn vui lòng thử lại sau hoặc nhắn trực tiếp cho Chúng mình nhé.',
      replace: n => `Không kết nối được với biểu mẫu. ${cap(n.addressText)} vui lòng thử lại sau hoặc nhắn trực tiếp cho ${cap(n.selfText)} nhé.` }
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

    const rules = [...REPLACEMENTS, ...EXTRA_SWAPS];
    nodesToProcess.forEach(node => {
      const original = node.nodeValue;
      let updated = original;
      rules.forEach(rule => {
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
    const displayName = guestName ? info.displayText : info.addressText;
    const targets = ['#guestCoverName', '#guestViewerName', '#heroCardGuestName', '#guestHeroName'];
    targets.forEach(id => {
      const el = H.$(id);
      if (el) el.textContent = displayName;
    });
  }

  // ---------- 6. Cập nhật câu chào mừng (welcome banner) ----------
  function patchDynamicMessages(info, guestName) {
    const welcomeText = H.$('#welcomeBannerText');
    if (welcomeText) {
      const current = welcomeText.textContent || '';
      const who = guestName ? info.displayText : info.addressText;
      if (current.trim()) {
        welcomeText.textContent = `Chào mừng ${who} — Lan & Chung rất vui được đón ${info.addressText} 💛`;
      }
    }
  }

  // ---------- 7. Chạy khi trang sẵn sàng ----------
  function run() {
    const guestName = readGuestName();
    const info = parseGuestAppellation(guestName);

    window.__weddingAppellation = {
      info,
      guestName,
      self: info.selfText,
      address: info.addressText,
      display: info.displayText,
      nameOnly: info.nameOnly,
      isCouple: info.isCouple,
      hasFamily: info.hasFamily
    };

    applyTextReplacements(info);
    applyGuestNameDisplay(info, guestName);
    patchDynamicMessages(info, guestName);

    document.dispatchEvent(new CustomEvent('wedding:appellationReady', { detail: info }));
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', run, { once: true });
  } else {
    run();
  }
})();
