import { useEffect, useRef } from 'react';
import { Modal as RNModal, type ModalProps } from 'react-native';
import { modalOpened } from '@/lib/modals';

/**
 * React Native's Modal, counted while it's open (lib/modals.ts). Use this one
 * everywhere, so pages that open by themselves know to wait for it.
 * `keepOpen` is for modals someone types in: a shared link or a home screen
 * shortcut waits for those instead of closing them.
 */
export function Modal({ keepOpen = false, ...props }: ModalProps & { keepOpen?: boolean }) {
  const visible = props.visible !== false;
  const close = useRef(props.onRequestClose);
  close.current = props.onRequestClose;
  useEffect(() => {
    if (!visible) return;
    return modalOpened({ keep: keepOpen, close: () => close.current?.({} as never) });
  }, [visible, keepOpen]);
  return <RNModal {...props} />;
}
