/*
========================================
GO TIME ADMIN
TOOLS & PRODUCTS NAVIGATION
========================================
*/

document.addEventListener("DOMContentLoaded", () => {
  const directories = [
    {
      id: "adminTools",
      title: "Go Time Tools",
      items: [
        ["Background Remover", "/tools/background-remover/index.html"],
        ["Font Maker", "/tools/font-maker/index.html"],
        ["Sprite Registry", "/tools/sprite-registry/index.html"],
        ["Vinyl Layer Studio", "/tools/vinyl-layer-studio/index.html"],
        ["Website Extractor", "/tools/website-extractor/index.html"],
        ["Widget Maker", "/tools/widget-maker/index.html"]
      ]
    },
    {
      id: "adminProducts",
      title: "Go Time Products",
      items: [
        ["Go Store", "/products/go-store/index.html"],
        ["Go Time Connect", "/products/go-time-connect/index.html"],
        ["QR Menu", "/products/qr-menu/index.html"]
      ]
    }
  ];

  directories.forEach(group => {
    const container = document.getElementById(group.id);
    if (!container) return;

    const details = document.createElement("details");
    const summary = document.createElement("summary");

    summary.textContent = group.title;
    details.appendChild(summary);

    group.items.forEach(([name, url]) => {
      const link = document.createElement("a");
      link.href = url;
      link.textContent = name;
      link.className = "admin-directory-link";
      details.appendChild(link);
    });

    container.replaceChildren(details);
  });
});
