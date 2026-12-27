/** Dropdowns built on Radix UI, which handles focus, arrow keys and type-ahead. */
import { CheckIcon, ChevronDownIcon } from "@heroicons/react/16/solid";
import { DropdownMenu } from "radix-ui";
import type { ReactNode } from "react";

export interface Option<T extends string> {
  value: T;
  /** Plain text, for type-ahead. */
  text: string;
  label: ReactNode;
}

interface PickerProps<T extends string> {
  /** What is being chosen, such as "Status". */
  name: string;
  value: T | null;
  options: Option<T>[];
  onChange: (value: T) => void;
  className?: string;
  children: ReactNode;
}

/** Choose one value. */
export function Picker<T extends string>({
  name,
  value,
  options,
  onChange,
  className = "picker",
  children,
}: PickerProps<T>) {
  const current = options.find((option) => option.value === value)?.text ?? "Not set";
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className={className} aria-label={`${name}: ${current}`}>
        {children}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="menu" align="start" sideOffset={4} collisionPadding={8}>
          <DropdownMenu.Label className="menu-label">{name}</DropdownMenu.Label>
          <DropdownMenu.RadioGroup
            value={value ?? ""}
            onValueChange={(next) => next !== value && onChange(next as T)}
          >
            {options.map((option) => (
              <DropdownMenu.RadioItem
                key={option.value}
                className="menu-item"
                value={option.value}
                textValue={option.text}
              >
                {option.label}
                <DropdownMenu.ItemIndicator className="menu-check">
                  <CheckIcon className="size-4" />
                </DropdownMenu.ItemIndicator>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

interface FilterMenuProps<T extends string> {
  name: string;
  values: T[];
  options: Option<T>[];
  onChange: (values: T[]) => void;
}

/** Choose any number of values. Stays open so several can be ticked. */
export function FilterMenu<T extends string>({
  name,
  values,
  options,
  onChange,
}: FilterMenuProps<T>) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className={values.length ? "filter active" : "filter"}>
        {name}
        {values.length > 0 && <span className="badge">{values.length}</span>}
        <ChevronDownIcon className="size-4" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="menu" align="start" sideOffset={4} collisionPadding={8}>
          {options.map((option) => (
            <DropdownMenu.CheckboxItem
              key={option.value}
              className="menu-item checkbox"
              textValue={option.text}
              checked={values.includes(option.value)}
              onSelect={(event) => event.preventDefault()}
              onCheckedChange={(checked) =>
                onChange(
                  checked
                    ? [...values, option.value]
                    : values.filter((value) => value !== option.value),
                )
              }
            >
              <span className="box">
                <DropdownMenu.ItemIndicator>
                  <CheckIcon className="size-3.5" />
                </DropdownMenu.ItemIndicator>
              </span>
              {option.label}
            </DropdownMenu.CheckboxItem>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
