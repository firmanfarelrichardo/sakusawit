<?php

namespace App\Services;

use App\Models\Estate;
use App\Models\TransactionCategory;
use App\Models\User;
use App\Models\Workspace;
use App\Models\WorkspaceMember;
use Illuminate\Support\Facades\DB;

class WorkspaceProvisioningService
{
    /**
     * @return list<array{type: string, group_name: string, name: string, slug: string}>
     */
    public static function defaultCategories(): array
    {
        return [
            ['type' => 'income', 'group_name' => 'Penjualan Panen', 'name' => 'Penjualan TBS', 'slug' => 'penjualan-tbs'],
            ['type' => 'income', 'group_name' => 'Penjualan Panen', 'name' => 'Penjualan Brondolan', 'slug' => 'penjualan-brondolan'],
            ['type' => 'income', 'group_name' => 'Lainnya', 'name' => 'Pemasukan Kebun Lainnya', 'slug' => 'pemasukan-lainnya'],

            ['type' => 'expense', 'group_name' => 'Biaya Panen', 'name' => 'Upah Panen (Dodos/Egrek)', 'slug' => 'upah-panen'],
            ['type' => 'expense', 'group_name' => 'Biaya Panen', 'name' => 'Ongkos Langsir', 'slug' => 'ongkos-langsir'],
            ['type' => 'expense', 'group_name' => 'Biaya Panen', 'name' => 'Muat & Angkut Truk', 'slug' => 'muat-angkut'],
            ['type' => 'expense', 'group_name' => 'Biaya Panen', 'name' => 'Potongan RAM / Kasbon / Iuran', 'slug' => 'potongan-lain-panen'],

            ['type' => 'expense', 'group_name' => 'Perawatan Kebun', 'name' => 'Pupuk (NPK/Urea/KCl/Dolomit)', 'slug' => 'pupuk'],
            ['type' => 'expense', 'group_name' => 'Perawatan Kebun', 'name' => 'Herbisida & Semprot Gulma', 'slug' => 'herbisida-semprot'],
            ['type' => 'expense', 'group_name' => 'Perawatan Kebun', 'name' => 'Upah Babat, Pruning & Piringan', 'slug' => 'babat-pruning'],

            ['type' => 'expense', 'group_name' => 'Operasional & Aset', 'name' => 'Alat Kebun & Perbaikan', 'slug' => 'alat-perbaikan'],
            ['type' => 'expense', 'group_name' => 'Operasional & Aset', 'name' => 'BBM & Transportasi Operasional', 'slug' => 'bbm-operasional'],
            ['type' => 'expense', 'group_name' => 'Operasional & Aset', 'name' => 'Cicilan, Pajak PBB & Lainnya', 'slug' => 'operasional-lainnya'],
        ];
    }

    public function provisionForUser(
        User $user,
        ?string $workspaceName = null,
        ?string $defaultRegion = null,
    ): Workspace {
        $existing = $user->primaryWorkspace();
        if ($existing !== null) {
            return $existing;
        }

        return DB::transaction(function () use ($user, $workspaceName, $defaultRegion): Workspace {
            $workspace = Workspace::create([
                'name' => $workspaceName ?: 'Kebun '.$user->name,
                'plan_tier' => 'free',
                'default_region' => $defaultRegion,
                'owner_user_id' => $user->id,
            ]);

            WorkspaceMember::create([
                'workspace_id' => $workspace->id,
                'user_id' => $user->id,
                'role' => 'owner',
            ]);

            Estate::create([
                'workspace_id' => $workspace->id,
                'name' => 'Kebun Utama',
                'area_hectares' => 2.00,
                'is_active' => true,
            ]);

            foreach (self::defaultCategories() as $category) {
                TransactionCategory::create([
                    'workspace_id' => $workspace->id,
                    'type' => $category['type'],
                    'group_name' => $category['group_name'],
                    'name' => $category['name'],
                    'slug' => $category['slug'],
                    'is_system_default' => true,
                ]);
            }

            return $workspace;
        });
    }
}
