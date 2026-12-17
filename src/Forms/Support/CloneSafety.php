<?php

declare(strict_types=1);

namespace Zvizvi\Villament\Forms\Support;

use Closure;
use Filament\Forms\Components\Repeater;
use ReflectionProperty;

/**
 * Whether the browser can clone an item faithfully.
 *
 * A client clone is the BLANK template's markup with the SOURCE item's state.
 * That is exact only when every component of the item is client-renderable
 * (`Renderability`): it draws everything it shows from the state. Anything
 * else — a non-native Select, a FileUpload, a nested Repeater, a `visible()`
 * closure reading the row — sends cloning back to stock's Livewire action,
 * for that repeater only.
 *
 * The item's header label is markup of the same kind. An `itemLabel()`
 * closure is evaluated on the server against each row's state, so the
 * template carries the blank row's label and a browser clone would show it
 * on the copy, where stock shows the source row's. A string labels every row
 * alike and keeps the browser clone.
 */
final class CloneSafety
{
    public static function isSafe(Repeater $repeater): bool
    {
        if (self::hasItemLabelClosure($repeater)) {
            return false;
        }

        $schema = $repeater->getChildSchema();

        return ($schema !== null) && Renderability::isFullyClientRenderable($schema);
    }

    /**
     * The raw `itemLabel()` value: asking `getItemLabel()` would evaluate the
     * closure, and what matters is that there is one. The contract test pins
     * the property.
     */
    private static function hasItemLabelClosure(Repeater $repeater): bool
    {
        if (! property_exists($repeater, 'itemLabel')) {
            return false;
        }

        return (new ReflectionProperty($repeater, 'itemLabel'))->getValue($repeater) instanceof Closure;
    }
}
