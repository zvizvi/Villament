<?php

declare(strict_types=1);

namespace Zvizvi\Villament\Support;

use Filament\Support\Contracts\HasLabel;
use Filament\Tables\Columns\Column;
use Illuminate\Contracts\Support\Htmlable;

/**
 * A column's label as plain text, for every place that prints it as text
 * rather than rendering it as the header's markup.
 */
final class ColumnLabel
{
    public static function plain(Column $column): string
    {
        $label = $column->getLabel();

        // A plugin that decorates the header with a whole popup can still name
        // the column: stripping tags alone would leave the popup's own text
        // (its buttons, its placeholders) glued to the name.
        if ($label instanceof HasLabel) {
            $label = $label->getLabel();
        }

        if ($label instanceof Htmlable) {
            return trim((string) preg_replace('/\s+/u', ' ', strip_tags($label->toHtml())));
        }

        return (string) $label;
    }
}
