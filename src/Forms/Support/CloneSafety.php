<?php

declare(strict_types=1);

namespace Zvizvi\Villament\Forms\Support;

use Closure;
use Filament\Actions\Action;
use Filament\Forms\Components\Repeater;
use ReflectionProperty;

/**
 * Whether the browser can clone an item faithfully.
 *
 * A client clone is the BLANK template's markup with the SOURCE item's state.
 * That is exact only when everything in the item draws what it shows from
 * the state:
 *
 * - every component of the item is client-renderable (`Renderability`) —
 *   anything else (a non-native Select, a FileUpload, a nested Repeater, a
 *   `visible()` closure reading the row) is rendered per row by the server;
 * - the item's HEADER is the same on a blank row as on the source row: no
 *   `itemLabel()` closure (it is evaluated against the item's state), and
 *   no header action — clone, delete, move, reorder, collapse, expand, or
 *   an extra item action — whose presentation may depend on the row
 *   (`ActionBehavior::hasStateDependentPresentation()`). A delete button
 *   stock hides for the source row must not reappear, functional, on its
 *   copy until the next server render.
 *
 * Anything else sends cloning back to stock's Livewire action, for that
 * repeater only. Static presentation (a label, a color, a tooltip) and a
 * string `itemLabel()` are the same on every row and keep the browser clone.
 */
final class CloneSafety
{
    /**
     * @param  list<Action>  $headerActions  the actions the item header renders
     */
    public static function isSafe(Repeater $repeater, array $headerActions = []): bool
    {
        $schema = $repeater->getChildSchema();

        if (($schema === null) || (! Renderability::isFullyClientRenderable($schema))) {
            return false;
        }

        if (self::itemLabel($repeater) instanceof Closure) {
            return false;
        }

        foreach ($headerActions as $action) {
            if (ActionBehavior::hasStateDependentPresentation($action)) {
                return false;
            }
        }

        return true;
    }

    /**
     * The raw `itemLabel()` configuration: a string (or nothing) labels
     * every row alike, a closure is evaluated per row. The contract test
     * pins the property.
     */
    private static function itemLabel(Repeater $repeater): mixed
    {
        $reflection = new ReflectionProperty($repeater, 'itemLabel');

        return $reflection->isInitialized($repeater) ? $reflection->getValue($repeater) : null;
    }
}
