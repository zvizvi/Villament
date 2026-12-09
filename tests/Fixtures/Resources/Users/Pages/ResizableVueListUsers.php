<?php

declare(strict_types=1);

namespace Zvizvi\Villament\Tests\Fixtures\Resources\Users\Pages;

/**
 * The users list with resizable columns turned on for this page alone - the
 * fixture panel's plugin leaves them off.
 */
class ResizableVueListUsers extends VueListUsers
{
    public function hasVillamentResizableColumns(): bool
    {
        return true;
    }
}
