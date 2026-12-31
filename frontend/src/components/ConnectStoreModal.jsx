import React from 'react';
import {
  Badge,
  Banner,
  BlockStack,
  InlineStack,
  List,
  Modal,
  Text,
} from '@shopify/polaris';

export function ConnectStoreModal({ open, onClose, sourceMode, storeDomain, onRetryApi }) {
  const isShopify = sourceMode === 'shopify';
  const isBackendMock = sourceMode === 'backend-mock';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Connect Shopify Development Store"
      primaryAction={{
        content: 'Retry API check',
        onAction: () => {
          onRetryApi();
          onClose();
        },
      }}
      secondaryActions={[
        {
          content: 'Close',
          onAction: onClose,
        },
      ]}
    >
      <Modal.Section>
        <BlockStack gap="400">
          <InlineStack align="space-between" blockAlign="center">
            <Text as="span" variant="bodyMd" fontWeight="medium">
              Current data source
            </Text>
            <Badge tone={isShopify ? 'success' : 'info'}>
              {isShopify
                ? `Live Shopify (${storeDomain})`
                : isBackendMock
                ? 'Backend API (Mock Mode)'
                : 'Frontend Demo Data'}
            </Badge>
          </InlineStack>

          <Banner
            tone={isShopify ? 'success' : 'info'}
            title={
              isShopify
                ? 'Connected to real store products'
                : 'Waiting for your UI approval before connecting'
            }
          >
            <Text as="p" variant="bodySm">
              {isShopify
                ? 'Your backend is pulling live read-only products from Shopify Admin GraphQL API.'
                : 'No live Shopify store is connected yet. Once you approve this Polaris UI, we will connect your development store in read-only mode (read_products scope only).'}
            </Text>
          </Banner>

          <BlockStack gap="200">
            <Text as="h3" variant="headingSm">
              Steps to pull real products from your dev store
            </Text>
            <List type="number">
              <List.Item>
                In your Shopify development store Admin, open{' '}
                <strong>Settings → Apps and sales channels → Develop apps</strong> and create a custom app.
              </List.Item>
              <List.Item>
                Under <strong>Admin API integration</strong>, enable only{' '}
                <code>read_products</code> (safe read-only scope — never modifies products).
              </List.Item>
              <List.Item>
                Install the app, copy the <code>shpat_...</code> Admin API token and your{' '}
                <code>your-store.myshopify.com</code> domain into <code>backend/.env</code> (never commit tokens to git).
              </List.Item>
            </List>
          </BlockStack>

          <pre className="seo-code-block">{`# backend/.env
PORT=4000
SHOPIFY_STORE_DOMAIN=your-dev.myshopify.com
SHOPIFY_ADMIN_ACCESS_TOKEN=shpat_xxxxxxxxxxxx
SHOPIFY_API_VERSION=2025-01`}</pre>
        </BlockStack>
      </Modal.Section>
    </Modal>
  );
}
