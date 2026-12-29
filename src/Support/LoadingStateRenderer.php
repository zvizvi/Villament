<?php

declare(strict_types=1);

namespace Zvizvi\Villament\Support;

use Filament\Tables\Table;
use Zvizvi\Villament\Forms\Support\HtmlFragments;

/**
 * The element stock puts in the content container while a lazily loaded table
 * waits for its first page (`.fi-ta-table-loading-ctn`), cut out of the HTML
 * Filament generates. It is not a copy of that markup: the bytes are
 * Filament's own, a custom `loadingPlaceholder()` included.
 */
final class LoadingStateRenderer
{
    /**
     * Null once the table's records are loaded: stock draws no loading state.
     */
    public function render(Table $table): ?string
    {
        if ($table->isLoaded()) {
            return null;
        }

        return HtmlFragments::elementWithClass(
            (fn (): string => $this->generateContentHtml())->call($table),
            'fi-ta-table-loading-ctn',
            'div',
        );
    }
}
