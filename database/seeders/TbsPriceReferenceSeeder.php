<?php

namespace Database\Seeders;

use App\Models\TbsPriceReference;
use Illuminate\Database\Seeder;

class TbsPriceReferenceSeeder extends Seeder
{
    public function run(): void
    {
        $references = [
            [
                'province' => 'Riau',
                'regency' => 'Kampar / Pelalawan',
                'buyer_name' => 'Referensi Disbun Riau (Swadaya)',
                'tree_age_years' => 10,
                'price_per_kg' => 3150,
                'effective_date' => now()->toDateString(),
                'notes' => 'Referensi indikatif umur puncak 10-20 tahun; sesuaikan dengan harga RAM lokal Anda.',
            ],
            [
                'province' => 'Sumatera Utara',
                'regency' => 'Labuhanbatu / Asahan',
                'buyer_name' => 'Referensi RAM Swadaya Sumut',
                'tree_age_years' => 10,
                'price_per_kg' => 3020,
                'effective_date' => now()->toDateString(),
                'notes' => 'Harga referensi lapangan indikatif; ubah manual sesuai nota timbang.',
            ],
            [
                'province' => 'Jambi',
                'regency' => 'Muaro Jambi / Bungo',
                'buyer_name' => 'Referensi Disbun Jambi',
                'tree_age_years' => 10,
                'price_per_kg' => 3080,
                'effective_date' => now()->toDateString(),
                'notes' => 'Referensi indikatif TBS swadaya.',
            ],
            [
                'province' => 'Kalimantan Tengah',
                'regency' => 'Kotawaringin Timur',
                'buyer_name' => 'Referensi RAM Kalteng',
                'tree_age_years' => 10,
                'price_per_kg' => 2940,
                'effective_date' => now()->toDateString(),
                'notes' => 'Referensi indikatif TBS swadaya.',
            ],
            [
                'province' => 'Kalimantan Barat',
                'regency' => 'Sanggau / Ketapang',
                'buyer_name' => 'Referensi RAM Kalbar',
                'tree_age_years' => 10,
                'price_per_kg' => 2890,
                'effective_date' => now()->toDateString(),
                'notes' => 'Referensi indikatif TBS swadaya.',
            ],
        ];

        foreach ($references as $item) {
            TbsPriceReference::updateOrCreate(
                [
                    'workspace_id' => null,
                    'province' => $item['province'],
                    'buyer_name' => $item['buyer_name'],
                ],
                $item
            );
        }
    }
}
