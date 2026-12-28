import styled from 'styled-components'

import {
  ACCENT,
  CARD,
  FONT_SMALL,
  INK,
  PHONE,
  RULE,
  SOFT_INK,
  WASH,
} from './theme'

export const Button = styled.button`
  height: 40px;
  padding: 0 14px;
  font: 500 16px/1 ${FONT_SMALL};
  color: ${INK};
  background: ${CARD};
  border: 1px solid ${RULE};
  border-radius: 3px;
  white-space: nowrap;
  cursor: pointer;

  &:hover {
    background: ${WASH};
  }
`
export const MainButton = styled(Button)`
  color: ${CARD};
  background: ${ACCENT};
  border-color: ${ACCENT};

  &:hover {
    background: ${INK};
    border-color: ${INK};
  }
`
// Underlined like a blank on a printed form. 16px keeps iPhones from zooming in.
export const Input = styled.input`
  width: 100%;
  min-width: 0;
  flex-shrink: 0;
  height: 40px;
  padding: 0 2px;
  font: 500 16px/1 ${FONT_SMALL};
  color: ${INK};
  background: none;
  border: 0;
  border-bottom: 1.5px solid ${INK};
  border-radius: 0;
  appearance: none;

  &::placeholder {
    color: ${SOFT_INK};
    opacity: 1;
  }
  &::-webkit-search-cancel-button {
    filter: grayscale(1);
  }
  &&&:focus-visible {
    outline: none;
    background: ${CARD};
    border-color: ${ACCENT};
    box-shadow: 0 2px 0 ${ACCENT};
  }
`
// A list of things to choose from.
export const Row = styled.button`
  display: flex;
  align-items: baseline;
  gap: 8px;
  width: 100%;
  min-height: 36px;
  padding: 7px 12px;
  font: inherit;
  text-align: left;
  color: ${INK};
  background: none;
  border: 0;
  border-top: 1px solid ${RULE};
  cursor: pointer;

  &:first-child {
    border-top: 0;
  }
  &:hover,
  &[aria-current] {
    background: ${WASH};
  }
  &:focus-visible {
    outline-offset: -2px;
  }
  i {
    color: ${SOFT_INK};
  }
  @media (max-width: ${PHONE}px) {
    min-height: 44px;
    padding-block: 11px;
  }
`
export const Dot = styled.span<{ $color: string }>`
  flex: none;
  display: inline-block;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: ${({ $color }) => $color};
`
export const Hidden = styled.span`
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
`
