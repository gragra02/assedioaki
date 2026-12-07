import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  PostReportNoticeModal,
  POST_REPORT_NOTICE_TITLE,
  POST_REPORT_NOTICE_TEXT,
  shouldOpenPostReportNotice
} from './PostReportNoticeModal';

function findButtonByText(
  node: React.ReactNode,
  label: string
): React.ReactElement<{ onClick?: () => void; children?: React.ReactNode }> | null {
  if (!React.isValidElement(node)) return null;
  const element = node as React.ReactElement<{
    onClick?: () => void;
    children?: React.ReactNode;
  }>;

  if (element.type === 'button' && element.props.children === label) {
    return element;
  }

  const children = React.Children.toArray(element.props.children);
  for (const child of children) {
    const match = findButtonByText(child, label);
    if (match) return match;
  }
  return null;
}

test('post-report notice modal opens after successful new report save and closes on clicking Entendi', () => {
  // 1. Does NOT open if saving fails or when editing an existing report
  assert.equal(
    shouldOpenPostReportNotice({ isEditMode: false, saveSucceeded: false }),
    false
  );
  assert.equal(
    shouldOpenPostReportNotice({ isEditMode: true, saveSucceeded: true }),
    false
  );

  // 2. Opens automatically right after a new report is saved successfully
  let isOpen = shouldOpenPostReportNotice({ isEditMode: false, saveSucceeded: true });
  assert.equal(isOpen, true);

  const handleClose = () => {
    isOpen = false;
  };

  let capturedTree: React.ReactNode = null;
  const CaptureModal: React.FC<{ open: boolean; close: () => void }> = ({ open, close }) => {
    const rendered = (
      PostReportNoticeModal as (p: { isOpen: boolean; onClose: () => void }) => React.ReactNode
    )({ isOpen: open, onClose: close });
    capturedTree = rendered;
    return <>{rendered}</>;
  };

  const openMarkup = renderToStaticMarkup(
    <CaptureModal open={isOpen} close={handleClose} />
  );

  assert.ok(openMarkup.includes('role="dialog"'));
  assert.ok(openMarkup.includes('aria-modal="true"'));
  assert.ok(openMarkup.includes('aria-labelledby="post-report-notice-title"'));
  assert.ok(openMarkup.includes(POST_REPORT_NOTICE_TITLE));
  assert.ok(openMarkup.includes(POST_REPORT_NOTICE_TEXT));
  assert.ok(openMarkup.includes('>Entendi</button>'));

  // 3. Clicking "Entendi" closes the modal
  const entendiButton = findButtonByText(capturedTree, 'Entendi');
  assert.ok(entendiButton, 'Expected to find primary "Entendi" button');
  assert.equal(typeof entendiButton.props.onClick, 'function');

  entendiButton.props.onClick!();
  assert.equal(isOpen, false);

  const closedMarkup = renderToStaticMarkup(
    <PostReportNoticeModal isOpen={isOpen} onClose={handleClose} />
  );
  assert.equal(closedMarkup, '');
});
