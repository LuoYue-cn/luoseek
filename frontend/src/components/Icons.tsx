import { MessageCirclePlus, Brain, ArrowUp, Square, ChevronDown, ChevronRight, Trash2 } from 'lucide-react';

const defaults = {
  NewChatIcon: MessageCirclePlus, DeepThinkIcon: Brain, SendArrowIcon: ArrowUp,
  StopSquareIcon: Square, ChevronDownDsIcon: ChevronDown, ChevronRightDsIcon: ChevronRight, TrashDsIcon: Trash2,
};
const overrides = import.meta.glob<typeof defaults>('./DeepSeekIcons.tsx', {eager:true});
export const {NewChatIcon, DeepThinkIcon, SendArrowIcon, StopSquareIcon, ChevronDownDsIcon, ChevronRightDsIcon, TrashDsIcon} =
  overrides['./DeepSeekIcons.tsx'] ?? defaults;
