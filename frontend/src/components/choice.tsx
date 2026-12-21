import { For } from "solid-js";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface ChoiceProps<T extends string> {
  label: string;
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
}

export const Choice = <T extends string>(props: ChoiceProps<T>) => (
  <Select
    value={props.value}
    onValueChange={(value: string | null) => {
      const option = props.options.find(([key]) => key === value);

      if (option) {
        props.onChange(option[0]);
      }
    }}
    disabled={props.disabled ?? false}
  >
    <SelectTrigger aria-label={props.label}>
      <SelectValue>
        {props.options.find(([key]) => key === props.value)?.[1]}
      </SelectValue>
    </SelectTrigger>
    <SelectContent>
      <For each={props.options}>
        {(option) => (
          <SelectItem value={option[0]} label={option[1]}>
            {option[1]}
          </SelectItem>
        )}
      </For>
    </SelectContent>
  </Select>
);
