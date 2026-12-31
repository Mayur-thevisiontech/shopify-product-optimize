/**
 * Realistic Shopify catalog mock dataset representing a healthy mix of
 * passing, warning, and failing SEO compatibility states across titles,
 * descriptions, and product image alt tags.
 */
export const MOCK_STORE = {
  name: 'Northwood Goods',
  domain: 'northwood-goods.myshopify.com',
  currency: 'USD',
};

export const MOCK_PRODUCTS = [
  {
    id: 'gid://shopify/Product/841200101',
    title: 'Stoneware Matte Ceramic Coffee Mug — 12 oz Sage',
    handle: 'stoneware-matte-ceramic-coffee-mug-sage',
    sku: 'NW-MUG-12SG',
    vendor: 'Northwood Home',
    productType: 'Coffee Mug',
    status: 'active',
    price: '$24.00',
    artVariant: 'mug',
    updatedAt: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
    descriptionHtml: `
      <p>Wheel-thrown stoneware mug crafted in small batches with a satin sage exterior glaze and smooth cream interior. Designed to retain heat comfortably through long mornings at your desk or kitchen table.</p>
      <h3>Key details</h3>
      <ul>
        <li>12 oz capacity, balanced three-finger handle</li>
        <li>Lead-free matte ceramic glaze, dishwasher and microwave safe</li>
        <li>Stacked footprint nests cleanly on open shelves</li>
      </ul>
      <p>Pairs seamlessly with our matching pour-over dripper and ceramic saucer set.</p>
    `,
    images: [
      {
        id: 'img-101-1',
        filename: 'sage-ceramic-mug-front.jpg',
        dimensions: '1800 × 1800',
        angle: 0,
        altText: 'Matte sage green 12 oz stoneware coffee mug front view',
        suggestedAlt: 'Matte sage green 12 oz stoneware coffee mug front view',
      },
      {
        id: 'img-101-2',
        filename: 'sage-ceramic-mug-handle.jpg',
        dimensions: '1800 × 1800',
        angle: 1,
        altText: 'Close-up of sage stoneware coffee mug handle and cream glaze rim',
        suggestedAlt: 'Close-up of sage stoneware coffee mug handle and cream glaze rim',
      },
      {
        id: 'img-101-3',
        filename: 'sage-ceramic-mug-table.jpg',
        dimensions: '1800 × 1200',
        angle: 2,
        altText: 'Sage ceramic coffee mug on warm oak counter beside morning pour-over',
        suggestedAlt: 'Sage ceramic coffee mug on warm oak counter beside morning pour-over',
      },
    ],
  },
  {
    id: 'gid://shopify/Product/841200102',
    title: 'Linen Shirt',
    handle: 'linen-shirt-summer',
    sku: 'NW-APP-LS04',
    vendor: 'Harbor Apparel',
    productType: 'Shirt',
    status: 'active',
    price: '$88.00',
    artVariant: 'shirt',
    updatedAt: new Date(Date.now() - 5 * 3600 * 1000).toISOString(),
    descriptionHtml: `<p>Lightweight button-down shirt made from breathable washed flax.</p>`,
    images: [
      {
        id: 'img-102-1',
        filename: 'IMG_4821.JPG',
        dimensions: '2048 × 2048',
        angle: 0,
        altText: '',
        suggestedAlt: 'Men’s relaxed-fit slate blue washed linen button-down shirt front view',
      },
      {
        id: 'img-102-2',
        filename: 'IMG_4822.JPG',
        dimensions: '2048 × 2048',
        angle: 1,
        altText: '',
        suggestedAlt: 'Close-up of breathable slate blue flax linen shirt collar and buttons',
      },
      {
        id: 'img-102-3',
        filename: 'IMG_4823.JPG',
        dimensions: '1600 × 2000',
        angle: 2,
        altText: 'IMG_4823',
        suggestedAlt: 'Model wearing relaxed slate blue linen shirt folded at cuffs',
      },
    ],
  },
  {
    id: 'gid://shopify/Product/841200103',
    title: 'Full-Grain Saddle Leather Tote Bag for Daily Commutes, Laptop, Travel & Work SKU-882910',
    handle: 'full-grain-leather-tote-bag',
    sku: 'NW-BAG-8829',
    vendor: 'Alder Craft',
    productType: 'Tote Bag',
    status: 'active',
    price: '$210.00',
    artVariant: 'tote',
    updatedAt: new Date(Date.now() - 11 * 3600 * 1000).toISOString(),
    descriptionHtml: `
      <h1>Everyday Leather Tote</h1>
      <p>Cut from vegetable-tanned saddle leather that develops a richer amber patina every season. Inside, a padded cotton sleeve keeps a 15-inch laptop separate from keys, chargers, and notebooks so your bag stays tidy during busy commutes.</p>
      <ul>
        <li>Full-grain Italian bridle leather with solid brass rivets</li>
        <li>Fits up to 15-inch laptop plus daily essentials</li>
        <li>Reinforced 10.5-inch shoulder drop for year-round coats</li>
      </ul>
    `,
    images: [
      {
        id: 'img-103-1',
        filename: 'leather-tote-cognac-front.jpg',
        dimensions: '2000 × 2000',
        angle: 0,
        altText: 'Cognac full-grain saddle leather tote bag with brass rivets',
        suggestedAlt: 'Cognac full-grain saddle leather tote bag with brass rivets',
      },
      {
        id: 'img-103-2',
        filename: 'leather-tote-interior.jpg',
        dimensions: '2000 × 2000',
        angle: 1,
        altText: '',
        suggestedAlt: 'Interior view of cognac leather tote bag showing padded 15-inch laptop sleeve',
      },
      {
        id: 'img-103-3',
        filename: 'leather-tote-stitching.jpg',
        dimensions: '1800 × 1800',
        angle: 2,
        altText: 'leather tote',
        suggestedAlt: 'Detail of hand-finished shoulder strap stitching on cognac leather tote',
      },
      {
        id: 'img-103-4',
        filename: 'leather-tote-side.jpg',
        dimensions: '1800 × 1800',
        angle: 0,
        altText: '',
        suggestedAlt: 'Side gusset profile of structured full-grain cognac leather tote bag',
      },
    ],
  },
  {
    id: 'gid://shopify/Product/841200104',
    title: 'Cedar & Smoked Amber Soy Wax Candle — 9 oz Jar',
    handle: 'cedar-smoked-amber-soy-wax-candle',
    sku: 'NW-CND-09AM',
    vendor: 'Northwood Home',
    productType: 'Candle',
    status: 'active',
    price: '$32.00',
    artVariant: 'candle',
    updatedAt: new Date(Date.now() - 26 * 3600 * 1000).toISOString(),
    descriptionHtml: `
      <p>Hand-poured with 100% American-grown soy wax and a braided cotton wick for an even, low-soot 55-hour burn. Top notes of crushed cedar needle settle into warm smoked amber and dry vetiver without overpowering smaller living spaces.</p>
      <ul>
        <li>9 oz reusable amber glass vessel with matte lid</li>
        <li>Phthalate-free fragrance oils blended in small batches</li>
        <li>Trim wick to 1/4 inch before each lighting</li>
      </ul>
      <p>Ideal for evening wind-downs, reading corners, and thoughtful housewarming gifts.</p>
    `,
    images: [
      {
        id: 'img-104-1',
        filename: 'cedar-amber-candle-jar.jpg',
        dimensions: '1800 × 1800',
        angle: 0,
        altText: 'Cedar and smoked amber 9 oz soy wax candle in reusable amber jar',
        suggestedAlt: 'Cedar and smoked amber 9 oz soy wax candle in reusable amber jar',
      },
      {
        id: 'img-104-2',
        filename: 'cedar-amber-candle-lit.jpg',
        dimensions: '1800 × 1800',
        angle: 1,
        altText: 'Lit soy wax candle with braided cotton wick on stone coaster',
        suggestedAlt: 'Lit soy wax candle with braided cotton wick on stone coaster',
      },
    ],
  },
  {
    id: 'gid://shopify/Product/841200105',
    title: 'Compact 75% Wireless Mechanical Keyboard — Tactile Switch',
    handle: 'compact-75-wireless-mechanical-keyboard',
    sku: 'NW-TEC-KB75',
    vendor: 'Kestrel Gear',
    productType: 'Keyboard',
    status: 'active',
    price: '$149.00',
    artVariant: 'keyboard',
    updatedAt: new Date(Date.now() - 2 * 86400 * 1000).toISOString(),
    descriptionHtml: `
      <p>Machined aluminum 75% mechanical keyboard offering seamless Bluetooth 5.2 and USB-C wired connectivity across macOS and Windows. Factory-lubed tactile switches deliver crisp feedback with muted acoustic dampening so it feels right at home in quiet offices or late-night studios.</p>
    `,
    images: [
      {
        id: 'img-105-1',
        filename: 'kb75-graphite-top.jpg',
        dimensions: '2400 × 1600',
        angle: 0,
        altText: 'Graphite 75% wireless mechanical keyboard top-down layout with emerald accent keys',
        suggestedAlt: 'Graphite 75% wireless mechanical keyboard top-down layout with emerald accent keys',
      },
      {
        id: 'img-105-2',
        filename: 'kb75-side-profile.jpg',
        dimensions: '2400 × 1600',
        angle: 1,
        altText: '',
        suggestedAlt: 'Side angle showing brushed aluminum frame and USB-C port on 75% keyboard',
      },
      {
        id: 'img-105-3',
        filename: 'kb75-switch-closeup.jpg',
        dimensions: '1800 × 1800',
        angle: 0,
        altText: 'Hot-swappable tactile mechanical key switch under PBT keycap',
        suggestedAlt: 'Hot-swappable tactile mechanical key switch under PBT keycap',
      },
    ],
  },
  {
    id: 'gid://shopify/Product/841200106',
    title: 'Botanical Vitamin C Brightening Facial Serum — 30 ml',
    handle: 'botanical-vitamin-c-brightening-serum',
    sku: 'NW-SKN-VC30',
    vendor: 'Solstice Skin',
    productType: 'Facial Serum',
    status: 'active',
    price: '$56.00',
    artVariant: 'serum',
    updatedAt: new Date(Date.now() - 3 * 86400 * 1000).toISOString(),
    descriptionHtml: `
      <p>Concentrated daily brightening serum combining 15% stabilized vitamin C, ferulic acid, and botanical squalane in a lightweight, fragrance-free emulsion that layers effortlessly beneath moisturizer and sunscreen.</p>
      <h3>How to apply</h3>
      <ul>
        <li>Press 3–4 drops onto clean, dry skin every morning</li>
        <li>Follow with broad-spectrum SPF 30 or higher</li>
        <li>Store in its UV-protective green glass dropper bottle</li>
      </ul>
      <p>Dermatologist tested for sensitive and combination skin types.</p>
    `,
    images: [
      {
        id: 'img-106-1',
        filename: 'vitamin-c-serum-bottle.jpg',
        dimensions: '1600 × 1600',
        angle: 0,
        altText: '30 ml emerald green glass dropper bottle of Botanical Vitamin C Brightening Serum',
        suggestedAlt: '30 ml emerald green glass dropper bottle of Botanical Vitamin C Brightening Serum',
      },
      {
        id: 'img-106-2',
        filename: 'vitamin-c-serum-texture.jpg',
        dimensions: '1600 × 1600',
        angle: 1,
        altText: 'Lightweight vitamin C serum droplet dispensed from glass pipette',
        suggestedAlt: 'Lightweight vitamin C serum droplet dispensed from glass pipette',
      },
    ],
  },
  {
    id: 'gid://shopify/Product/841200107',
    title: 'INSULATED STAINLESS WATER BOTTLE — BEST SELLER!!',
    handle: 'insulated-stainless-bottle-24oz',
    sku: 'NW-OUT-B24',
    vendor: 'Kestrel Gear',
    productType: 'Water Bottle',
    status: 'active',
    price: '$38.00',
    artVariant: 'bottle',
    updatedAt: new Date(Date.now() - 4 * 86400 * 1000).toISOString(),
    descriptionHtml: `<p style="font-family: Calibri, sans-serif; mso-line-height-rule: exactly;">Double-wall vacuum insulated stainless steel water bottle keeps drinks cold for 24 hours or hot for 12 hours. Leak-proof spout lid fits standard car cup holders.</p>`,
    images: [
      {
        id: 'img-107-1',
        filename: 'bottle-navy-24oz.jpg',
        dimensions: '1500 × 1500',
        angle: 0,
        altText: 'bottle',
        suggestedAlt: '24 oz deep navy insulated stainless steel water bottle with leak-proof lid',
      },
      {
        id: 'img-107-2',
        filename: 'bottle-lid-open.jpg',
        dimensions: '1500 × 1500',
        angle: 1,
        altText: '',
        suggestedAlt: 'Open spout lid detail on 24 oz navy stainless steel water bottle',
      },
    ],
  },
  {
    id: 'gid://shopify/Product/841200108',
    title: 'Weatherproof Waxed Canvas Daypack — 22L Olive',
    handle: 'weatherproof-waxed-canvas-daypack-22l',
    sku: 'NW-BAG-22OL',
    vendor: 'Alder Craft',
    productType: 'Backpack',
    status: 'active',
    price: '$165.00',
    artVariant: 'backpack',
    updatedAt: new Date(Date.now() - 5 * 86400 * 1000).toISOString(),
    descriptionHtml: `
      <p>Built from 18 oz water-repellent waxed cotton canvas and full-grain leather straps, this 22L daypack handles sudden rain showers on city bike commutes and weekend trail loops alike.</p>
      <h3>Storage layout</h3>
      <ul>
        <li>Suspended 16-inch laptop compartment with side-zip access</li>
        <li>Front zippered organizer for cables, passport, and keys</li>
        <li>Dual gusseted water bottle pockets with drainage eyelets</li>
      </ul>
      <p>Backed by our lifetime stitching and hardware repair guarantee.</p>
    `,
    images: [
      {
        id: 'img-108-1',
        filename: 'waxed-canvas-daypack-olive.jpg',
        dimensions: '2000 × 2000',
        angle: 0,
        altText: 'Olive 22L weatherproof waxed canvas daypack with leather straps',
        suggestedAlt: 'Olive 22L weatherproof waxed canvas daypack with leather straps',
      },
      {
        id: 'img-108-2',
        filename: 'daypack-side-pocket.jpg',
        dimensions: '2000 × 2000',
        angle: 1,
        altText: '',
        suggestedAlt: 'Side pocket and zipper access on olive 22L waxed canvas backpack',
      },
      {
        id: 'img-108-3',
        filename: 'daypack-back-panel.jpg',
        dimensions: '1800 × 1800',
        angle: 0,
        altText: 'Padded breathable shoulder straps and back panel of olive daypack',
        suggestedAlt: 'Padded breathable shoulder straps and back panel of olive daypack',
      },
      {
        id: 'img-108-4',
        filename: 'daypack-open-main.jpg',
        dimensions: '1800 × 1800',
        angle: 1,
        altText: 'Open main compartment showing 16-inch padded laptop sleeve inside olive daypack',
        suggestedAlt: 'Open main compartment showing 16-inch padded laptop sleeve inside olive daypack',
      },
    ],
  },
  {
    id: 'gid://shopify/Product/841200109',
    title: 'Merino Wool Herringbone Throw Blanket — Terracotta',
    handle: 'merino-wool-herringbone-throw-terracotta',
    sku: 'NW-HOM-TH07',
    vendor: 'Northwood Home',
    productType: 'Throw Blanket',
    status: 'active',
    price: '$128.00',
    artVariant: 'throw',
    updatedAt: new Date(Date.now() - 6 * 86400 * 1000).toISOString(),
    descriptionHtml: `
      <p>Woven from extra-fine mulesing-free merino wool in a classic herringbone pattern with hand-twisted cream fringe. Drapes warmly across sofas, reading chairs, and the foot of a queen bed without feeling heavy or itchy.</p>
      <ul>
        <li>Generous 52 × 72 inch size</li>
        <li>Naturally breathable temperature-regulating merino fibers</li>
        <li>Dry clean or cold hand wash with gentle wool detergent</li>
      </ul>
    `,
    images: [
      {
        id: 'img-109-1',
        filename: 'merino-throw-terracotta-folded.jpg',
        dimensions: '2000 × 1500',
        angle: 0,
        altText: 'Folded terracotta and cream herringbone merino wool throw blanket',
        suggestedAlt: 'Folded terracotta and cream herringbone merino wool throw blanket',
      },
      {
        id: 'img-109-2',
        filename: 'merino-throw-fringe.jpg',
        dimensions: '1800 × 1800',
        angle: 1,
        altText: 'Detail of hand-twisted fringe on terracotta merino wool blanket',
        suggestedAlt: 'Detail of hand-twisted fringe on terracotta merino wool blanket',
      },
    ],
  },
  {
    id: 'gid://shopify/Product/841200110',
    title: 'Wireless Headphones',
    handle: 'wireless-headphones-anc',
    sku: 'NW-TEC-HP02',
    vendor: 'Kestrel Gear',
    productType: 'Headphones',
    status: 'active',
    price: '$229.00',
    artVariant: 'headphones',
    updatedAt: new Date(Date.now() - 7 * 86400 * 1000).toISOString(),
    descriptionHtml: ``,
    images: [
      {
        id: 'img-110-1',
        filename: 'DSC01920.png',
        dimensions: '2000 × 2000',
        angle: 0,
        altText: '',
        suggestedAlt: 'Matte charcoal over-ear wireless noise-canceling headphones front view',
      },
      {
        id: 'img-110-2',
        filename: 'DSC01921.png',
        dimensions: '2000 × 2000',
        angle: 1,
        altText: '',
        suggestedAlt: 'Folded over-ear wireless headphones resting inside travel pouch',
      },
    ],
  },
  {
    id: 'gid://shopify/Product/841200111',
    title: 'Terracotta Self-Watering Indoor Planter — 6 Inch',
    handle: 'terracotta-self-watering-planter-6in',
    sku: 'NW-HOM-PL06',
    vendor: 'Northwood Home',
    productType: 'Planter',
    status: 'active',
    price: '$42.00',
    artVariant: 'planter',
    updatedAt: new Date(Date.now() - 8 * 86400 * 1000).toISOString(),
    descriptionHtml: `
      <p>Keep ferns, pothos, and culinary herbs thriving for up to two weeks between refills. Unglazed terracotta draws just the right amount of moisture upward from the nested ceramic reservoir, preventing soggy roots and dry spells alike.</p>
      <ul>
        <li>6-inch diameter fits standard nursery grow pots</li>
        <li>Sub-irrigation reservoir holds 16 oz of water</li>
        <li>Cork underside pads protect wood windowsills and tables</li>
      </ul>
      <p>Ships in recyclable molded-pulp packaging ready for gifting.</p>
    `,
    images: [
      {
        id: 'img-111-1',
        filename: 'terracotta-planter-6in.jpg',
        dimensions: '1800 × 1800',
        angle: 0,
        altText: '6-inch terracotta self-watering indoor planter holding leafy green plant',
        suggestedAlt: '6-inch terracotta self-watering indoor planter holding leafy green plant',
      },
      {
        id: 'img-111-2',
        filename: 'terracotta-planter-reservoir.jpg',
        dimensions: '1800 × 1800',
        angle: 1,
        altText: 'photo 2',
        suggestedAlt: 'Cutaway showing water reservoir beneath 6-inch terracotta planter pot',
      },
      {
        id: 'img-111-3',
        filename: 'terracotta-planter-scale.jpg',
        dimensions: '1800 × 1800',
        angle: 0,
        altText: 'Terracotta self-watering planter styled on sunny apartment windowsill',
        suggestedAlt: 'Terracotta self-watering planter styled on sunny apartment windowsill',
      },
    ],
  },
  {
    id: 'gid://shopify/Product/841200112',
    title: 'Minimalist Brushed Brass Field Watch — 38 mm Strap',
    handle: 'minimalist-brushed-brass-field-watch-38mm',
    sku: 'NW-ACC-FW38',
    vendor: 'Alder Craft',
    productType: 'Watch',
    status: 'draft',
    price: '$185.00',
    artVariant: 'watch',
    updatedAt: new Date(Date.now() - 10 * 86400 * 1000).toISOString(),
    descriptionHtml: `
      <p>Everyday 38 mm quartz field watch pairing a warm brushed brass case with a scratch-resistant sapphire crystal and matte ivory dial. Quietly legible indices and a supple Italian leather strap transition cleanly from office hours to weekend errands.</p>
      <ul>
        <li>5 ATM water resistance for rain and handwashing</li>
        <li>Swiss quartz movement with 3-year battery life</li>
        <li>Quick-release 20 mm strap pins for tool-free swaps</li>
      </ul>
    `,
    images: [
      {
        id: 'img-112-1',
        filename: 'field-watch-38mm-dial.jpg',
        dimensions: '1800 × 1800',
        angle: 0,
        altText: '38 mm minimalist brushed brass field watch with ivory dial and dark leather strap',
        suggestedAlt: '38 mm minimalist brushed brass field watch with ivory dial and dark leather strap',
      },
      {
        id: 'img-112-2',
        filename: 'field-watch-wrist.jpg',
        dimensions: '1800 × 1800',
        angle: 1,
        altText: 'Brushed brass 38 mm field watch worn on wrist showing low-profile case',
        suggestedAlt: 'Brushed brass 38 mm field watch worn on wrist showing low-profile case',
      },
    ],
  },
];
