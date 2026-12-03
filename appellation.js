'use strict';

// ==========================================
// DANH XƯNG TỰ ĐỘNG THEO TÊN KHÁCH MỜI (APPALLATION)
// ==========================================
// Đọc tên khách từ link (?to=...&role=...), suy luận vai xưng hô
// (anh / chị / bạn / bác / cô chú / anh chị / các em ...) rồi đổi
// toàn bộ cách xưng hô trong trang cho phù hợp.
//
// Ví dụ:
//   ?to=Anh+Khánh        → tự xưng "em/chúng em", gọi khách là "anh Khánh"
//   ?to=Chị+Lan          → tự xưng "em/chúng em"
//   ?to=Bạn+Minh         → xưng "mình/chúng mình", gọi là "bạn Minh"
//   ?to=Cô+Hương         → xưng "cháu/chúng cháu", gọi là "cô Hương"
//   ?to=Anh+Tuấn+&+Chị+Linh → xưng "em/chúng em", gọi là "anh chị Tuấn & Linh"
//   ?to=Em+Nam           → xưng "anh chị/chúng mình", gọi là "em Nam"
//   (không có danh xưng) → mặc định xưng "bạn/chúng mình"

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

  // ---------- 2. Suy luận nhóm danh xưng ----------
  // Tiền tố xưng hô có thể nằm đầu tên khách. So khớp KHÔNG dấu để
  // chấp nhận "Anh", "ANH", "anh.", "anh,", ...
  function stripDiacritics(text) {
    return String(text)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd').replace(/Đ/g, 'D');
  }

  // Nhóm xưng hô: mỗi nhóm có { address: cách GỌI khách, self: cách TỰ XƯNG của cô dâu chú rể }
  const APPELLATION_GROUPS = {
    // Khách là người lớn tuổi hơn rõ ràng (cô, chú, dượng, mợ, bác...)
    elder: {
      self: { single: 'cháu', plural: 'chúng cháu' },
      address: { single: 'cô/chú', plural: 'cô chú' }
    },
    // Bác/cụ lớn tuổi hơn cô chú
    grand: {
      self: { single: 'cháu', plural: 'chúng cháu' },
      address: { single: 'bác', plural: 'các bác' }
    },
    // Khách cùng thế hệ, xưng "anh/chị" (khách là anh/chị, mình xưng em)
    sibling: {
      self: { single: 'em', plural: 'chúng em' },
      address: { single: 'anh/chị', plural: 'anh chị' }
    },
    // Khách là người em (mình xưng anh chị)
    junior: {
      self: { single: 'anh chị', plural: 'chúng mình' },
      address: { single: 'em', plural: 'các em' }
    },
    // Bạn bè đồng trang lứa — xưng "mình/chúng mình"
    peer: {
      self: { single: 'mình', plural: 'chúng mình' },
      address: { single: 'bạn', plural: 'các bạn' }
    }
  };

  // Từ khoá nhận diện — đặt TRƯỚC, so khớp bằng prefix không dấu của từng từ.
  const PREFIX_RULES = [
    // Thế hệ trên: cụ, ông, bà, bác
    { prefixes: ['cu', 'ong', 'ba', 'bac'], group: 'grand' },
    // Cô dượng, chú, mợ, cậu — người lớn tuổi hơn một bậc
    { prefixes: ['co', 'chu', 'cuu', 'mong', 'duong', 'bang'], group: 'elder' },
    // Anh/chị — cùng thế hệ nhưng khách lớn hơn mình (mình xưng em)
    { prefixes: ['anh', 'chi'], group: 'sibling' },
    // Em — khách nhỏ hơn (mình xưng anh chị)
    { prefixes: ['em'], group: 'junior' },
    // Bạn — ngang hàng
    { prefixes: ['ban'], group: 'peer' }
  ];

  // Tách phần tên khỏi phần danh xưng. Trả về { group, title, name }.
  function parseGuestAppellation(rawName) {
    const clean = String(rawName || '').replace(/\s+/g, ' ').trim();
    if (!clean) {
      return {
        group: APPELLATION_GROUPS.peer,
        addressText: 'Quý khách',
        selfText: 'bạn',
        nameOnly: ''
      };
    }

    const words = clean.split(' ');
    const first = stripDiacritics(words[0]).toLowerCase().replace(/[.,!?:;]+$/g, '');

    for (const rule of PREFIX_RULES) {
      if (rule.prefixes.includes(first)) {
        const rest = words.slice(1).join(' ').trim();
        const group = APPELLATION_GROUPS[rule.group];
        const hasExplicitCouple = /(&|va|và|\+|,|hai|2)\b/i.test(stripDiacritics(clean));
        const isPlural = hasExplicitCouple || /\b(và|&|va|couple|gia dinh|gia đình|hai vc|vc)\b/i.test(clean);
        return {
          group,
          addressText: isPlural ? group.address.plural : group.address.single,
          selfText: isPlural ? group.self.plural : group.self.single,
          nameOnly: rest || clean
        };
      }
    }

    // Không có tiền tố xưng hô — mặc định xưng như bạn bè.
    const hasExplicitCouple = /\b(và|&|va)\b/i.test(stripDiacritics(clean));
    return {
      group: APPELLATION_GROUPS.peer,
      addressText: hasExplicitCouple ? APPELLATION_GROUPS.peer.address.plural : APPELLATION_GROUPS.peer.address.single,
      selfText: hasExplicitCouple ? APPELLATION_GROUPS.peer.self.plural : APPELLATION_GROUPS.peer.self.single,
      nameOnly: clean
    };
  }

  // ---------- 3. Đổi xưng hô trong các câu văn có sẵn ----------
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
    { find: 'Với tất cả yêu thương,', replace: () => `Với tất cả yêu thương,` },
    // Wish feed heading
    { find: 'Lời chúc từ khách mời', replace: () => `Lời chúc từ khách mời` },
    { find: 'Những lời yêu thương gửi đến Lan & Chung.', replace: () => `Những lời yêu thương gửi đến Lan & Chung.` }
  ];

  function cap(text) {
    return String(text || '').charAt(0).toUpperCase() + String(text || '').slice(1);
  }

  function applyTextReplacements(info) {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        // Bỏ qua các node trong script/style hoặc node đã xử lý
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

    // Xử lý cả các thẻ chứa placeholder như "bạn" ở #guestHeroName
    const guestHeroName = H.$('#guestHeroName');
    if (guestHeroName) {
      guestHeroName.setAttribute('data-appellation-processed', 'true');
    }
  }

  // ---------- 4. Áp vào các vị trí hiển thị tên khách ----------
  function applyGuestNameDisplay(info, guestName) {
    const displayName = guestName || info.addressText;
    const targets = ['#guestCoverName', '#guestViewerName', '#heroCardGuestName', '#guestHeroName'];
    targets.forEach(id => {
      const el = H.$(id);
      if (el) el.textContent = displayName;
    });
  }

  // ---------- 5. Cập nhật các câu lời chúc động (welcome, love messages) ----------
  function patchDynamicMessages(info) {
    // Chào mừng (welcome-banner)
    const welcomeText = H.$('#welcomeBannerText');
    if (welcomeText) {
      const current = welcomeText.textContent || '';
      if (current.includes('Chào mừng bạn đã ghé thăm')) {
        welcomeText.textContent = `Chào mừng ${info.addressText} đã ghé thăm thiệp cưới của Lan & Chung 💛`;
      }
    }

    // Ghi đè các hằng lời chúc "thả tim" (LOVE_MESSAGES)
    if (window.__weddingLoveMessagesPatched) return;
    window.__weddingLoveMessagesPatched = true;
  }

  // ---------- 6. Chạy khi trang sẵn sàng ----------
  function run() {
    const guestName = readGuestName();
    const info = parseGuestAppellation(guestName);

    // Lưu vào global để các module khác đọc nếu cần
    window.__weddingAppellation = {
      info,
      guestName,
      self: info.selfText,
      address: info.addressText,
      nameOnly: info.nameOnly
    };

    applyTextReplacements(info);
    applyGuestNameDisplay(info, guestName);
    patchDynamicMessages(info);

    // Bắn event để module khác có thể nghe và tự điều chỉnh nếu cần
    document.dispatchEvent(new CustomEvent('wedding:appellationReady', { detail: info }));
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', run, { once: true });
  } else {
    run();
  }
})();
