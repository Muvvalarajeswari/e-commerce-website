const PRODUCT_IMAGE_BY_ID = {
  'MOB-1001': '/images/products/smartphone-samsung.jpg',
  'MOB-1002': '/images/products/smartphone-redmi.jpg',
  'MOB-1003': '/images/products/smartphone-vivo.jpg',
  'MOB-1004': '/images/products/smartphone-oneplus.jpg',
  'LAP-1001': '/images/products/laptop-hp.jpg',
  'LAP-1002': '/images/products/laptop-dell.jpg',
  'ACC-1001': '/images/products/wireless-earbuds.jpg',
  'ACC-1002': '/images/products/wireless-mouse.jpg',
  'ACC-1003': '/images/products/usb-c-cable.jpg',
};

export function getProductImage(product) {
  if (!product) return null;

  if (product.image_url) {
    return product.image_url;
  }

  const normalizedId = String(product.product_id || '').trim().toUpperCase();
  if (PRODUCT_IMAGE_BY_ID[normalizedId]) {
    return PRODUCT_IMAGE_BY_ID[normalizedId];
  }

  const name = String(product.product_name || '').toLowerCase();
  const category = String(product.category || '').toLowerCase();

  if (name.includes('samsung')) return PRODUCT_IMAGE_BY_ID['MOB-1001'];
  if (name.includes('redmi')) return PRODUCT_IMAGE_BY_ID['MOB-1002'];
  if (name.includes('vivo')) return PRODUCT_IMAGE_BY_ID['MOB-1003'];
  if (name.includes('oneplus')) return PRODUCT_IMAGE_BY_ID['MOB-1004'];
  if (name.includes('hp')) return PRODUCT_IMAGE_BY_ID['LAP-1001'];
  if (name.includes('dell')) return PRODUCT_IMAGE_BY_ID['LAP-1002'];
  if (name.includes('earbud') || name.includes('headphone')) return PRODUCT_IMAGE_BY_ID['ACC-1001'];
  if (name.includes('mouse')) return PRODUCT_IMAGE_BY_ID['ACC-1002'];
  if (name.includes('cable') || name.includes('usb')) return PRODUCT_IMAGE_BY_ID['ACC-1003'];

  if (name.includes('laptop') || category.includes('laptop')) {
    return PRODUCT_IMAGE_BY_ID['LAP-1001'];
  }
  if (
    name.includes('phone') ||
    name.includes('mobile') ||
    category.includes('mobile')
  ) {
    return PRODUCT_IMAGE_BY_ID['MOB-1001'];
  }
  if (category.includes('accessor')) {
    return PRODUCT_IMAGE_BY_ID['ACC-1001'];
  }

  return null;
}
