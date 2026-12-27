"use strict";

/*
========================================
GO TIME SOFTWARE
SHARED CATALOG DATA
========================================
*/

export const catalog = {
  tools: [
    {
      id: "background-remover",
      name: "Background Remover Studio",
      category: "Image & Design",
      description:
        "Remove image backgrounds and prepare artwork for creative projects.",
      features: [
        "Background editing",
        "Image preparation",
        "Creative asset workflow"
      ],
      url: "/tools/background-remover/",
      demoUrl: "/tools/background-remover/",
      image: "",
      purchaseUrl: "",
      status: "Available to explore"
    },
    {
      id: "font-maker",
      name: "Font Maker",
      category: "Image & Design",
      description:
        "Create and customize lettering for creative projects and branding.",
      features: [
        "Lettering design",
        "Creative customization",
        "Reusable assets"
      ],
      url: "/tools/font-maker/",
      demoUrl: "/tools/font-maker/",
      image: "",
      purchaseUrl: "",
      status: "Available to explore"
    },
    {
      id: "sprite-registry",
      name: "Sprite Registry Studio",
      category: "Game Development",
      description:
        "Organize sprite sheets, animation metadata, and JSON registrations.",
      features: [
        "Sprite management",
        "Animation configuration",
        "JSON registry export"
      ],
      url: "/tools/sprite-registry/",
      demoUrl: "/tools/sprite-registry/",
      image: "",
      purchaseUrl: "",
      status: "Available to explore"
    },
    {
      id: "vinyl-layer-studio",
      name: "Vinyl Layer Studio",
      category: "Image & Design",
      description:
        "Prepare and organize layered artwork for vinyl-based design projects.",
      features: [
        "Layer organization",
        "Design preparation",
        "Export workflow"
      ],
      url: "/tools/vinyl-layer-studio/",
      demoUrl: "/tools/vinyl-layer-studio/",
      image: "",
      purchaseUrl: "",
      status: "Available to explore"
    },
    {
      id: "website-extractor",
      name: "Website Extractor",
      category: "Web Development",
      description:
        "Collect and organize website resources into manageable project files.",
      features: [
        "Website resource collection",
        "File organization",
        "Project preparation"
      ],
      url: "/tools/website-extractor/",
      demoUrl: "/tools/website-extractor/",
      image: "",
      purchaseUrl: "",
      status: "Available to explore"
    },
    {
      id: "widget-maker",
      name: "Widget Maker",
      category: "Web Development",
      description:
        "Create reusable interactive components for websites and applications.",
      features: [
        "Interactive components",
        "Reusable widgets",
        "Embed preparation"
      ],
      url: "/tools/widget-maker/",
      demoUrl: "/tools/widget-maker/",
      image: "",
      purchaseUrl: "",
      status: "Available to explore"
    }
  ],

  products: [
    {
      id: "go-store",
      name: "Go Store",
      category: "Commerce",
      description:
        "A portable storefront concept for displaying products and supporting customer sales.",
      features: [
        "Portable storefront",
        "Product presentation",
        "Customer ordering"
      ],
      url: "/products/go-store/",
      demoUrl: "/products/go-store/",
      image: "",
      purchaseUrl: "",
      status: "In development"
    },
    {
      id: "go-time-connect",
      name: "Go Time Connect",
      category: "Communication",
      description:
        "A communication platform being developed for messaging, calls, and connected teams.",
      features: [
        "Messaging interface",
        "Contacts",
        "Communication tools"
      ],
      url: "/products/go-time-connect/",
      demoUrl: "/products/go-time-connect/",
      image: "",
      purchaseUrl: "",
      status: "In development"
    },
    {
      id: "qr-menu",
      name: "QR Menu",
      category: "Commerce",
      description:
        "A digital menu experience designed for customers accessing menus through QR codes.",
      features: [
        "Digital menu",
        "QR access",
        "Customer-friendly browsing"
      ],
      url: "/products/qr-menu/",
      demoUrl: "/products/qr-menu/",
      image: "",
      purchaseUrl: "",
      status: "Available to explore"
    }
  ]
};

export function getCatalogItems(type = "all") {
  if (type === "tools") return [...catalog.tools];
  if (type === "products") return [...catalog.products];

  return [...catalog.tools, ...catalog.products];
}

export function getCatalogItem(id) {
  return getCatalogItems().find(item => item.id === id) || null;
}

export function getCategories(type = "all") {
  return [
    ...new Set(
      getCatalogItems(type).map(item => item.category)
    )
  ];
}
